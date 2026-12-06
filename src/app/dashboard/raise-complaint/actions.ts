"use server";

import { requireAdminDb } from "@/lib/firebase-admin";
import { getServerActor } from "@/lib/server-auth";
import { uploadEvidenceBuffer } from "@/lib/storage-server-upload";
import { sendNotificationServer } from "@/lib/notifications-server";
import { GoogleGenAI } from "@google/genai";
import { awardPoints } from "@/lib/reward-engine";
import { calculateDeterministicFallbackSLA } from "@/lib/sla-config";

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 4000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

interface RecentComplaintItem {
  id: string;
  created_at?: string;
  category?: string;
  building_id?: string;
  room_id?: string;
}

interface VisionDetectionPayload {
  model: string;
  model_type: string;
  detections: Array<{ class?: string; confidence?: number }>;
  detected_object: string | null;
  summary: unknown;
  image: { width?: number; height?: number } | null;
}

export async function submitComplaint(formData: FormData) {
  try {
    const actor = await getServerActor();
    if (!actor) return { success: false, error: "Not authenticated" };

    const adminDb = requireAdminDb();

    const category = formData.get("category") as string;
    const buildingId = formData.get("buildingId") as string;
    const floorId = formData.get("floorId") as string;
    const roomId = formData.get("roomId") as string;
    let description = formData.get("description") as string;
    const file = formData.get("file") as File | null;

    const hasImage = Boolean(file && file.size > 0);
    const hasDesc = Boolean(description && description.trim().length > 0);

    if (!hasImage && !hasDesc) {
      return {
        success: false,
        error: "Please provide a description or an image to submit a complaint.",
      };
    }

    // Anti-Spam: Rate Limit & Duplicate Detection
    const recentSnap = await adminDb
      .collection("complaints")
      .where("user_id", "==", actor.uid)
      .get();
    const allUserDocs: RecentComplaintItem[] = recentSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<RecentComplaintItem, "id">),
    }));

    // Sort client-side to avoid composite index
    allUserDocs.sort((a, b) => {
      const aTime = new Date(a.created_at || 0).getTime();
      const bTime = new Date(b.created_at || 0).getTime();
      return bTime - aTime;
    });

    const recentDocs = allUserDocs.slice(0, 5);

    const now = new Date();
    const oneMinuteAgo = new Date(now.getTime() - 60 * 1000);
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    if (recentDocs.length > 0) {
      const lastDate = new Date(recentDocs[0].created_at || 0);
      if (lastDate > oneMinuteAgo) {
        return {
          success: false,
          error: "Rate limit exceeded. You can only submit 1 complaint per minute.",
        };
      }
    }

    let isSpam = false;
    let spamWarning = "";
    for (const prevDoc of recentDocs) {
      const docDate = new Date(prevDoc.created_at || 0);
      if (
        docDate > twentyFourHoursAgo &&
        prevDoc.category === category &&
        prevDoc.building_id === buildingId &&
        prevDoc.room_id === roomId
      ) {
        isSpam = true;
        spamWarning = "This looks like a duplicate report. No points awarded.";
        break;
      }
    }

    let imageUrl = (formData.get("imageUrl") as string | null) || null;
    if (imageUrl && !imageUrl.startsWith("http")) {
      imageUrl = null;
    }

    let imageBuffer: Buffer | null = null;
    if (hasImage && file) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        imageBuffer = Buffer.from(arrayBuffer);
      } catch (bufErr: unknown) {
        console.error("Failed to read image arrayBuffer:", bufErr);
      }
    }

    // Step 1: Server-side upload fallback when client did not pre-upload to Storage
    if (imageBuffer && !imageUrl) {
      const timestamp = Date.now();
      const ext = file?.name?.split(".").pop() || "jpg";
      const filename = `${timestamp}_${Math.random().toString(36).substring(7)}.${ext}`;
      imageUrl = await uploadEvidenceBuffer({
        storagePath: `complaints/${actor.uid}/${filename}`,
        buffer: imageBuffer,
        contentType: file?.type || "image/jpeg",
      });
    }

    const FLASK_URL = process.env.FLASK_API_URL || "http://127.0.0.1:5001";

    // Step 2 & Step 3: Run Flask YOLO26n visual detection and Gemini multimodal/NLP reasoning IN PARALLEL
    const aiResult = { 
      detectedObject: "", 
      material: "unknown",
      severity: "MEDIUM", 
      confidence: 0, 
      reasoning: "", 
      recommendedAction: "Pending assignment",
      get detected_object() { return this.detectedObject; },
      get reasoning_text() { return this.reasoning; },
      get recommended_department() { return this.recommendedAction; },
      get severity_score() { 
        switch((this.severity || '').toUpperCase()) {
          case 'CRITICAL': return 9;
          case 'HIGH': return 7;
          case 'MEDIUM': return 5;
          default: return 2;
        }
      }
    };

    const yoloPromise = (async (): Promise<{
      yoloSuccess: boolean;
      ai_vision_detection: VisionDetectionPayload | null;
    }> => {
      if (!hasImage || !imageBuffer || !file) {
        return { yoloSuccess: false, ai_vision_detection: null };
      }
      try {
        const yoloFormData = new FormData();
        const blob = new Blob([new Uint8Array(imageBuffer)], {
          type: file.type || "image/jpeg",
        });
        yoloFormData.append("image", blob, file.name || "complaint.jpg");

        const yoloRes = await fetchWithTimeout(
          `${FLASK_URL}/analyze-image`,
          {
            method: "POST",
            body: yoloFormData,
          },
          5000
        );

        if (yoloRes.ok) {
          const yoloData = await yoloRes.json();
          if (yoloData.success) {
            return {
              yoloSuccess: true,
              ai_vision_detection: {
                model: yoloData.model || "yolo26n",
                model_type: yoloData.model_type || "object_detection",
                detections: yoloData.detections || [],
                detected_object: yoloData.detected_object || null,
                summary: yoloData.summary || null,
                image: yoloData.image || null,
              },
            };
          }
        }
      } catch (yErr: unknown) {
        console.warn(
          "Flask /analyze-image call failed:",
          yErr instanceof Error ? yErr.message : yErr
        );
      }
      return { yoloSuccess: false, ai_vision_detection: null };
    })();

    const geminiPromise = (async (): Promise<{
      geminiSuccess: boolean;
      parsed?: Record<string, unknown>;
      fallbackReasoning?: string;
    }> => {
      if (!process.env.GEMINI_API_KEY) return { geminiSuccess: false };
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        let rawText = "";

        if (hasImage && hasDesc && imageBuffer) {
          const result = await withTimeout(
            ai.models.generateContent({
              model: "gemini-3.5-flash-lite",
              contents: [
                `You are analyzing a campus infrastructure complaint using BOTH the photo and description.
Category: ${category}
User Description: ${description}

Return ONLY a valid JSON object with NO extra text and NO markdown:
{
  "detectedObject": "what object or surface is damaged",
  "material": "one of: wooden, plastic, metal, upholstered, concrete, glass, unknown",
  "severity": "one of: LOW, MEDIUM, HIGH, CRITICAL",
  "confidence": 90,
  "reasoning": "A concise 1-2 sentence explanation combining visual evidence and user text.",
  "recommendedAction": "what maintenance action should be taken"
}`,
                { inlineData: { data: imageBuffer.toString("base64"), mimeType: file!.type || "image/jpeg" } },
              ],
            }),
            8000,
            "Gemini multimodal analysis"
          );
          rawText = result.text || "";
        } else if (hasImage && imageBuffer) {
          const result = await withTimeout(
            ai.models.generateContent({
              model: "gemini-3.5-flash-lite",
              contents: [
                `You are analyzing a campus infrastructure complaint based ONLY on this photo.
Category: ${category}

Return ONLY a valid JSON object with NO extra text and NO markdown:
{
  "detectedObject": "what object or surface is damaged",
  "material": "one of: wooden, plastic, metal, upholstered, concrete, glass, unknown",
  "severity": "one of: LOW, MEDIUM, HIGH, CRITICAL",
  "confidence": 90,
  "reasoning": "What you see in the image and why it is an issue.",
  "recommendedAction": "what maintenance action should be taken",
  "generatedDescription": "A concise complaint description generated from the image"
}`,
                { inlineData: { data: imageBuffer.toString("base64"), mimeType: file!.type || "image/jpeg" } },
              ],
            }),
            8000,
            "Gemini image analysis"
          );
          rawText = result.text || "";
        } else if (hasDesc) {
          const result = await withTimeout(
            ai.models.generateContent({
              model: "gemini-3.5-flash-lite",
              contents: `You are analyzing a campus infrastructure complaint based ONLY on this description.
Category: ${category}
Description: ${description}

Return ONLY a valid JSON object with NO extra text and NO markdown:
{
  "detectedObject": "what object is damaged based on the text",
  "material": "one of: wooden, plastic, metal, upholstered, concrete, glass, unknown",
  "severity": "one of: LOW, MEDIUM, HIGH, CRITICAL",
  "confidence": 90,
  "reasoning": "A concise 1-2 sentence explanation based on the text.",
  "recommendedAction": "what maintenance action should be taken"
}`,
            }),
            8000,
            "Gemini text analysis"
          );
          rawText = result.text || "";
        }

        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          return {
            geminiSuccess: true,
            parsed: JSON.parse(jsonMatch[0]) as Record<string, unknown>,
          };
        }
        if (rawText) {
          return { geminiSuccess: true, fallbackReasoning: rawText };
        }
      } catch (geminiErr: unknown) {
        console.warn(
          "Gemini reasoning unavailable:",
          geminiErr instanceof Error ? geminiErr.message : geminiErr
        );
      }
      return { geminiSuccess: false };
    })();

    const [{ yoloSuccess, ai_vision_detection }, geminiOutcome] = await Promise.all([
      yoloPromise,
      geminiPromise,
    ]);

    const geminiSuccess = geminiOutcome.geminiSuccess;
    if (geminiOutcome.parsed) {
      const p = geminiOutcome.parsed;
      if (typeof p.detectedObject === "string" && p.detectedObject) {
        aiResult.detectedObject = p.detectedObject;
      }
      if (typeof p.material === "string" && p.material) {
        aiResult.material = p.material;
      }
      if (typeof p.severity === "string" && ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(p.severity.toUpperCase())) {
        aiResult.severity = p.severity.toUpperCase();
      }
      if (typeof p.confidence === "number") {
        aiResult.confidence = p.confidence;
      }
      if (typeof p.reasoning === "string" && p.reasoning) {
        aiResult.reasoning = p.reasoning;
      }
      if (typeof p.recommendedAction === "string" && p.recommendedAction) {
        aiResult.recommendedAction = p.recommendedAction;
      }
      if (
        typeof p.generatedDescription === "string" &&
        p.generatedDescription &&
        !hasDesc
      ) {
        description = p.generatedDescription;
      }
    } else if (geminiOutcome.fallbackReasoning) {
      aiResult.reasoning = geminiOutcome.fallbackReasoning;
    }

    // Step 4: Honest Evidence Synthesis across Gemini & YOLO26n
    if (!geminiSuccess || !aiResult.detectedObject || aiResult.detectedObject.toLowerCase() === 'unknown') {
      if (yoloSuccess && ai_vision_detection) {
        const detectedClasses = (ai_vision_detection.detections || [])
          .map((d) => d.class || "")
          .filter(Boolean);
        if (detectedClasses.length > 0) {
          aiResult.detectedObject = detectedClasses.join(', ');
          aiResult.confidence = Math.round((ai_vision_detection.detections[0]?.confidence || 0.8) * 100);
          aiResult.reasoning = `YOLO26n baseline detected: ${detectedClasses.join(', ')}. Supplementary cloud reasoning temporarily unavailable; complaint recorded for technician inspection.`;
          aiResult.severity = "MEDIUM";
          aiResult.recommendedAction = `Inspect detected ${detectedClasses[0]} in ${category}`;
        } else {
          // YOLO26n baseline processed image with no COCO object (e.g. wall crack, peeling paint, pipe leak)
          aiResult.detectedObject = category ? `${category} defect` : "Infrastructure defect";
          aiResult.confidence = 75;
          aiResult.reasoning = `Visual evidence verified (${ai_vision_detection.image?.width || 'N/A'}x${ai_vision_detection.image?.height || 'N/A'}px analyzed by YOLO26n baseline; no generic COCO objects detected). Supplementary cloud reasoning unavailable; complaint categorized as ${category} from user report.`;
          aiResult.severity = "MEDIUM";
          aiResult.recommendedAction = `Physical inspection for ${category}`;
        }
      } else {
        // Text-only or vision offline
        aiResult.detectedObject = category ? `${category} issue` : "Reported issue";
        aiResult.confidence = hasDesc ? 60 : 40;
        aiResult.reasoning = hasDesc 
          ? `Complaint recorded from user description for ${category}. Cloud NLP reasoning temporarily unavailable; queued for standard maintenance review.`
          : "Complaint recorded with standard priority and queued for manual maintenance review.";
        aiResult.severity = "MEDIUM";
        aiResult.recommendedAction = `Inspect reported ${category}`;
      }
    }

    // Step 5: Deterministic fallback SLA estimate & XGBoost ML API
    let slaHours = calculateDeterministicFallbackSLA(category, aiResult.severity || 'MEDIUM', 50);
    let slaPredictedDays: number | null = null;
    try {
      const mlResponse = await fetchWithTimeout(
        `${FLASK_URL}/predict-sla`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: category,
            severity: aiResult.severity || 'MEDIUM',
            damage_score: 50,
            emergency_score: 50,
            duplicate_count: 0,
            room_health_score: 75,
            building_type: "Academic",
            time_of_year: "Monsoon",
            is_weekend: new Date().getDay() === 0 || new Date().getDay() === 6 ? 1 : 0,
            technician_workload: 3,
            department: "General",
            material: aiResult.material || 'unknown'
          })
        },
        5000
      );
      if (mlResponse.ok) {
        const mlData = await mlResponse.json();
        if (mlData.predicted_days) {
          slaPredictedDays = Number(mlData.predicted_days);
          slaHours = slaPredictedDays * 24;
        }
      }
    } catch (mlErr) {
      console.error("ML API Call failed:", mlErr);
    }

    if (slaPredictedDays === null && slaHours) {
      slaPredictedDays = Math.round((slaHours / 24) * 10) / 10;
    }

    // Step 6: Evidence Fusion
    let evidence_fusion = null;
    try {
      const fusionRes = await fetchWithTimeout(
        `${FLASK_URL}/fuse-evidence`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: description,
            gemini: geminiSuccess ? aiResult : null,
            yolo: ai_vision_detection,
            location: `${buildingId || ''} ${floorId || ''} ${roomId || ''}`.trim()
          })
        },
        5000
      );
      if (fusionRes.ok) {
        const fusionData = await fusionRes.json();
        if (fusionData.status !== 'insufficient_evidence' || fusionData.explanation) {
          evidence_fusion = fusionData;
        }
      }
    } catch (fErr) {
      console.error("Evidence Fusion API Call failed silently:", fErr);
    }

    // Phase 3: State Reconciliation
    let state_reconciliation = { state: "INSUFFICIENT_CONTEXT" };
    try {
      if (category && buildingId) {
        const historySnap = await adminDb
          .collection('complaints')
          .where('building_id', '==', buildingId)
          .get();
        const historyData = historySnap.docs.map((d) => ({ id: d.id, ...d.data() }));

        const reconRes = await fetchWithTimeout(
          `${FLASK_URL}/reconcile-state`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              new_context: {
                category: category,
                building_id: buildingId,
                floor_id: floorId,
                room_id: roomId,
                ai_severity: aiResult.severity || 'MEDIUM',
                ai_detected_object:
                  aiResult.detectedObject && aiResult.detectedObject.toLowerCase() !== 'unknown'
                    ? aiResult.detectedObject
                    : hasImage
                    ? 'Detected infrastructure defect'
                    : 'Reported campus infrastructure issue',
                evidence_fusion: evidence_fusion
              },
              history: historyData
            })
          },
          5000
        );
        if (reconRes.ok) {
          state_reconciliation = await reconRes.json();
        }
      }
    } catch (sErr) {
      console.error('State Reconciliation API Call failed silently:', sErr);
    }

    // Phase 4: Explainability
    let explainability = null;
    try {
      const explRes = await fetchWithTimeout(
        `${FLASK_URL}/explain-decision`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            gemini: aiResult,
            yolo: ai_vision_detection,
            fusion: evidence_fusion,
            reconciliation: state_reconciliation
          })
        },
        5000
      );
      if (explRes.ok) {
        explainability = await explRes.json();
      }
    } catch (eErr) {
      console.error('Explainability API Call failed silently:', eErr);
    }

    // Phase 5: Uncertainty-aware Evidence Fusion
    let uncertainty_assessment = null;
    try {
      const uncRes = await fetchWithTimeout(
        `${FLASK_URL}/assess-uncertainty`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            description: description,
            location: `${buildingId || ''} ${floorId || ''} ${roomId || ''}`.trim(),
            gemini: aiResult,
            yolo: ai_vision_detection,
            fusion: evidence_fusion,
            reconciliation: state_reconciliation
          })
        },
        5000
      );
      if (uncRes.ok) {
        uncertainty_assessment = await uncRes.json();
      }
    } catch (uErr) {
      console.error('Uncertainty Assessment API Call failed silently:', uErr);
    }

    const slaDeadline = new Date(Date.now() + slaHours * 60 * 60 * 1000).toISOString();
    const nowIso = new Date().toISOString();

    const docRef = await adminDb.collection('complaints').add({
      user_id: actor.uid,
      user_email: actor.email || "unknown@student.edu",
      user_name: actor.full_name || "Unknown Student",
      category,
      description,
      building: buildingId || "Unknown Building",
      room: roomId || "Unknown Room",
      location: `${buildingId || ''} ${floorId || ''} ${roomId || ''}`.trim() || "Unknown Location",
      building_id: buildingId || null,
      floor_id: floorId || null,
      room_id: roomId || null,
      before_photo_url: imageUrl,
      image_url: imageUrl,
      ai_detected_object: aiResult.detectedObject,
      ai_material: aiResult.material || 'unknown',
      sla_predicted_days: slaPredictedDays,
      predicted_days: slaPredictedDays,
      sla_hours: slaHours,
      ai_severity: aiResult.severity || 'MEDIUM',
      ai_reasoning: aiResult.reasoning,
      ai_vision_detection: ai_vision_detection,
      evidence_fusion: evidence_fusion,
      state_reconciliation: state_reconciliation,
      explainability: explainability,
      uncertainty_assessment: uncertainty_assessment,
      detection_confidence: aiResult.confidence || 0,
      ai_recommended_action: aiResult.recommendedAction,
      ai_analysis: {
        detectedObject: aiResult.detectedObject,
        material: aiResult.material,
        severity: aiResult.severity,
        confidence: aiResult.confidence,
        reasoning: aiResult.reasoning,
        recommendedAction: aiResult.recommendedAction,
      },
      status: 'submitted',
      assigned_to: null,
      assignedToUid: null,
      assigned_to_name: null,
      assignedToName: null,
      assigned_to_email: null,
      assignedToEmail: null,
      assigned_to_dept: null,
      assignedToDepartment: null,
      assigned_at: null,
      assignedAt: null,
      assigned_technician: null,
      technician_name: null,
      technician_email: null,
      severity: aiResult.severity || 'MEDIUM',
      priority: aiResult.severity || 'MEDIUM',
      sla_deadline: slaDeadline,
      created_at: nowIso,
      updated_at: nowIso,
      isSpam: isSpam,
      pointsAwarded: 0,
      points_awarded: 0,
      is_spam: isSpam,
      verificationStatus: 'pending',
      verification_status: 'pending'
    });

    await sendNotificationServer({
      title: "New Infrastructure Complaint Submitted",
      message: `New complaint #${docRef.id.substring(0, 8)} (${category}) submitted at ${buildingId || 'Campus'}. Awaiting administrative review.`,
      type: "NEW_SUBMISSION",
      targetRole: "admin",
      complaintId: docRef.id
    });

    if (!isSpam) {
      await awardPoints(actor.uid, docRef.id, 'submit');
    }

    return {
      success: true,
      complaintId: docRef.id,
      warning: spamWarning,
      ai: {
        detected_object: aiResult.detected_object,
        severity_score: aiResult.severity_score,
        reasoning_text: aiResult.reasoning_text,
        recommended_department: aiResult.recommended_department,
        sla_deadline: new Date(slaDeadline).toLocaleString()
      }
    };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to submit complaint. Please try again.";
    console.error("COMPLAINT SUBMISSION ERROR:", message);
    return { success: false, error: message };
  }
}




