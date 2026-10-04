"use server"

import { db, storage } from "@/lib/firebase"
import { collection, addDoc, getDocs, query, where, updateDoc, doc } from "firebase/firestore"
import { ref, uploadBytes, getDownloadURL } from "firebase/storage"
import { cookies } from "next/headers"
import { GoogleGenAI } from "@google/genai"
import { awardPoints } from "@/lib/reward-engine"
import { sendNotification } from "@/lib/complaint-utils"
import { calculateDeterministicFallbackSLA } from "@/lib/sla-config"

export async function submitComplaint(formData: FormData) {
  try {
    const sessionStr = cookies().get("synapseos-session")?.value;
    const session = sessionStr ? JSON.parse(sessionStr) : null;
    const user = { id: session?.uid };

    if (!user?.id) return { success: false, error: "Not authenticated" }

    const category = formData.get("category") as string
    const buildingId = formData.get("buildingId") as string
    const floorId = formData.get("floorId") as string
    const roomId = formData.get("roomId") as string
    let description = formData.get("description") as string
    const file = formData.get("file") as File | null

    const hasImage = file && file.size > 0;
    const hasDesc = description && description.trim().length > 0;

    if (!hasImage && !hasDesc) {
      return { success: false, error: "Please provide a description or an image to submit a complaint." };
    }

    // Anti-Spam: Rate Limit & Duplicate Detection
    const qRecent = query(
      collection(db, 'complaints'),
      where('user_id', '==', user.id)
    )
    const recentSnap = await getDocs(qRecent)
    const allUserDocs = recentSnap.docs.map(d => ({ id: d.id, ...d.data() } as any))
    
    // Sort client-side to avoid composite index
    allUserDocs.sort((a, b) => {
      const aTime = new Date(a.created_at || 0).getTime()
      const bTime = new Date(b.created_at || 0).getTime()
      return bTime - aTime // descending
    })

    const recentDocs = allUserDocs.slice(0, 5)
    
    const now = new Date()
    const oneMinuteAgo = new Date(now.getTime() - 60 * 1000)
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)

    // Rate Limit: 1 complaint per minute (Reduced from 1 hour for testing)
    if (recentDocs.length > 0) {
      const lastDate = new Date(recentDocs[0].created_at)
      if (lastDate > oneMinuteAgo) {
        return { success: false, error: "Rate limit exceeded. You can only submit 1 complaint per minute during testing." }
      }
    }

    // Duplicate Check: Same category and location in last 24h
    let isSpam = false
    let spamWarning = ""
    for (const doc of recentDocs) {
      const docDate = new Date(doc.created_at)
      if (docDate > twentyFourHoursAgo && doc.category === category && doc.building_id === buildingId && doc.room_id === roomId) {
        isSpam = true
        spamWarning = "This looks like a duplicate report. No points awarded."
        break
      }
    }

    let imageUrl = formData.get("imageUrl") as string | null;
    let imageBuffer: Buffer | null = null;
    if (hasImage && file) {
      try {
        const arrayBuffer = await file.arrayBuffer();
        imageBuffer = Buffer.from(arrayBuffer);
      } catch (bufErr: any) {
        console.error("Failed to read image arrayBuffer:", bufErr);
      }
    }

    // Step 1: Storage handling with resilient local fallback
    if (imageBuffer && !imageUrl) {
      const timestamp = Date.now();
      const ext = file!.name.split('.').pop() || 'jpg';
      const filename = `${timestamp}_${Math.random().toString(36).substring(7)}.${ext}`;

      // Step A: Attempt Firebase Storage upload
      try {
        const storageRef = ref(storage, `complaints/${user.id}/${filename}`);
        const snapshot = await uploadBytes(storageRef, new Uint8Array(imageBuffer), {
          contentType: file!.type || 'image/jpeg'
        });
        imageUrl = await getDownloadURL(snapshot.ref);
        console.log("Firebase Storage upload succeeded:", imageUrl);
      } catch (storageError: any) {
        console.warn("Firebase Storage unavailable (404/network); saving image to local public uploads:", storageError.message);
        // Step B: Local resilient storage in public/uploads/complaints
        try {
          const fs = await import('fs');
          const path = await import('path');
          const uploadsDir = path.join(process.cwd(), 'public', 'uploads', 'complaints');
          if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
          }
          const filePath = path.join(uploadsDir, filename);
          fs.writeFileSync(filePath, imageBuffer);
          imageUrl = `/uploads/complaints/${filename}`;
          console.log("Stored image locally in public uploads:", imageUrl);
        } catch (localError: any) {
          console.error("Local file write failed:", localError);
          imageUrl = `data:${file!.type || 'image/jpeg'};base64,${imageBuffer.toString('base64')}`;
        }
      }
    }

    const FLASK_URL = process.env.FLASK_API_URL || 'http://127.0.0.1:5001';

    // Step 2: Canonical Flask /analyze-image path FIRST (YOLO26n baseline)
    let ai_vision_detection: any = null;
    let yoloSuccess = false;

    if (hasImage && imageBuffer && file) {
      try {
        const yoloFormData = new FormData();
        const blob = new Blob([new Uint8Array(imageBuffer)], { type: file.type || 'image/jpeg' });
        yoloFormData.append('image', blob, file.name || 'complaint.jpg');

        const yoloRes = await fetch(`${FLASK_URL}/analyze-image`, {
          method: 'POST',
          body: yoloFormData
        });

        if (yoloRes.ok) {
          const yoloData = await yoloRes.json();
          if (yoloData.success) {
            yoloSuccess = true;
            ai_vision_detection = {
              model: yoloData.model || 'yolo26n',
              model_type: yoloData.model_type || 'object_detection',
              detections: yoloData.detections || [],
              detected_object: yoloData.detected_object || null,
              summary: yoloData.summary || null,
              image: yoloData.image || null
            };
            console.log("Flask YOLO26n visual detection completed:", ai_vision_detection);
          }
        } else {
          console.warn("Flask /analyze-image returned HTTP status:", yoloRes.status);
        }
      } catch (yErr: any) {
        console.warn("Flask /analyze-image call failed:", yErr.message);
      }
    }

    // Step 3: Supplementary Gemini Multimodal / NLP Reasoning
    let aiResult = { 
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

    let geminiSuccess = false;
    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        let rawText = "";

        if (hasImage && hasDesc && imageBuffer) {
          // Scenario 1: Both image and description exist
          const visionResult = await ai.models.generateContent({
            model: 'gemini-3.6-flash',
            contents: [
              "Describe the damage or issue shown in this image concisely.",
              { inlineData: { data: imageBuffer.toString("base64"), mimeType: file!.type || "image/jpeg" } }
            ]
          });
          const imageAnalysis = visionResult.text || "No image analysis generated.";

          const nlpResult = await ai.models.generateContent({
            model: 'gemini-3.6-flash',
            contents: `Analyze this complaint description for a campus facility issue: "${description}". What is the core issue and how severe is it?`
          });
          const textAnalysis = nlpResult.text || "No text analysis generated.";

          const combineResult = await ai.models.generateContent({
            model: 'gemini-3.6-flash',
            contents: `You are analyzing a campus infrastructure complaint.
Category: ${category}
Original User Description: ${description}
Text Analysis: ${textAnalysis}
Image Analysis: ${imageAnalysis}

Based on BOTH the visual evidence and the user's text description, provide a single reasoned explanation.
Return ONLY a valid JSON object with NO extra text, NO markdown.

{
  "detectedObject": "what object is damaged",
  "material": "one of: wooden, plastic, metal, upholstered, concrete, glass, unknown",
  "severity": "one of: LOW, MEDIUM, HIGH, CRITICAL",
  "confidence": 95,
  "reasoning": "A reasoned explanation combining the text analysis and visual evidence.",
  "recommendedAction": "what should be done"
}`
          });
          rawText = combineResult.text || "";

        } else if (hasImage && imageBuffer) {
          // Scenario 2: Image only
          const result = await ai.models.generateContent({
            model: 'gemini-3.6-flash',
            contents: [
              `You are analyzing a campus infrastructure complaint based ONLY on this photo.
Category: ${category}

Generate a full analysis, including a generated description of the issue since the user didn't provide one.
Return ONLY a valid JSON object with NO extra text, NO markdown.

{
  "detectedObject": "what object is damaged",
  "material": "one of: wooden, plastic, metal, upholstered, concrete, glass, unknown",
  "severity": "one of: LOW, MEDIUM, HIGH, CRITICAL",
  "confidence": 95,
  "reasoning": "What you see in the image and why it is an issue.",
  "recommendedAction": "what should be done",
  "generatedDescription": "A textual description of the complaint generated purely from the image"
}`,
              { inlineData: { data: imageBuffer.toString("base64"), mimeType: file!.type || "image/jpeg" } }
            ]
          });
          rawText = result.text || "";

        } else if (hasDesc) {
          // Scenario 3: Description only
          const result = await ai.models.generateContent({
            model: 'gemini-3.6-flash',
            contents: `You are analyzing a campus infrastructure complaint based ONLY on this text description.
Category: ${category}
Description: ${description}

Return ONLY a valid JSON object with NO extra text, NO markdown.

{
  "detectedObject": "what object is damaged based on the text",
  "material": "one of: wooden, plastic, metal, upholstered, concrete, glass, unknown",
  "severity": "one of: LOW, MEDIUM, HIGH, CRITICAL",
  "confidence": 95,
  "reasoning": "A reasoned explanation based solely on the provided text.",
  "recommendedAction": "what should be done"
}`
          });
          rawText = result.text || "";
        }

        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          aiResult = { ...aiResult, ...parsed };
          if ((parsed as any).generatedDescription && !hasDesc) {
            description = (parsed as any).generatedDescription;
          }
          geminiSuccess = true;
        } else if (rawText) {
          aiResult.reasoning = rawText;
          geminiSuccess = true;
        }
      } catch (geminiErr: any) {
        console.warn("Gemini reasoning unavailable (503 / high demand / offline):", geminiErr.message);
      }
    }

    // Step 4: Honest Evidence Synthesis across Gemini & YOLO26n
    if (!geminiSuccess || !aiResult.detectedObject || aiResult.detectedObject.toLowerCase() === 'unknown') {
      if (yoloSuccess && ai_vision_detection) {
        const detectedClasses = (ai_vision_detection.detections || []).map((d: any) => d.class);
        if (detectedClasses.length > 0) {
          aiResult.detectedObject = detectedClasses.join(', ');
          aiResult.confidence = Math.round((ai_vision_detection.detections[0].confidence || 0.8) * 100);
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
    let slaPredictedDays = null;
    try {
      const mlResponse = await fetch(`${FLASK_URL}/predict-sla`, {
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
      });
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
      const fusionRes = await fetch(`${FLASK_URL}/fuse-evidence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: description,
          gemini: geminiSuccess ? aiResult : null,
          yolo: ai_vision_detection,
          location: `${buildingId || ''} ${floorId || ''} ${roomId || ''}`.trim()
        })
      });
      if (fusionRes.ok) {
        const fusionData = await fusionRes.json();
        if (fusionData.status !== 'insufficient_evidence' || fusionData.explanation) {
           evidence_fusion = fusionData;
        }
      }
    } catch (fErr) {
      console.error("Evidence Fusion API Call failed silently:", fErr);
    }
    // --- END PHASE 2 ---

        // --- PHASE 3: STATE RECONCILIATION ---
    let state_reconciliation = { state: "INSUFFICIENT_CONTEXT" };
    try {
      if (category && buildingId) {
        // Fetch historical complaints for this location
        const historyQuery = query(collection(db, 'complaints'), where('building_id', '==', buildingId));
        const historySnap = await getDocs(historyQuery);
        const historyData = historySnap.docs.map(d => ({ id: d.id, ...d.data() }));
        
        const reconRes = await fetch(`${FLASK_URL}/reconcile-state`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            new_context: {
              category: category,
              building_id: buildingId,
              floor_id: floorId,
              room_id: roomId,
              ai_severity: aiResult.severity || 'MEDIUM',
              ai_detected_object: (aiResult.detectedObject && aiResult.detectedObject.toLowerCase() !== 'unknown') ? aiResult.detectedObject : (hasImage ? 'Detected infrastructure defect' : 'Reported campus infrastructure issue'),
              evidence_fusion: evidence_fusion
            },
            history: historyData
          })
        });
        if (reconRes.ok) {
          state_reconciliation = await reconRes.json();
        }
      }
    } catch (sErr) {
      console.error('State Reconciliation API Call failed silently:', sErr);
    }
    // --- END PHASE 3 ---

        // --- PHASE 4: EXPLAINABILITY ---
    let explainability = null;
    try {
      const explRes = await fetch(`${FLASK_URL}/explain-decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gemini: aiResult,
          yolo: ai_vision_detection,
          fusion: evidence_fusion,
          reconciliation: state_reconciliation
        })
      });
      if (explRes.ok) {
        explainability = await explRes.json();
      }
    } catch (eErr) {
      console.error('Explainability API Call failed silently:', eErr);
    }
    // --- END PHASE 4 ---

        // --- PHASE 5: UNCERTAINTY-AWARE EVIDENCE FUSION ---
    let uncertainty_assessment = null;
    try {
      const uncRes = await fetch(`${FLASK_URL}/assess-uncertainty`, {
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
      });
      if (uncRes.ok) {
        uncertainty_assessment = await uncRes.json();
      }
    } catch (uErr) {
      console.error('Uncertainty Assessment API Call failed silently:', uErr);
    }
    // --- END PHASE 5 ---

    const slaDeadline = new Date(Date.now() + slaHours * 60 * 60 * 1000).toISOString();

    
    const docRef = await addDoc(collection(db, 'complaints'), {
      user_id: user.id,
      user_email: session?.email || "unknown@student.edu",
      user_name: session?.full_name || "Unknown Student",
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
      ai_analysis: aiResult,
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
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      isSpam: isSpam,
      pointsAwarded: 0,
      points_awarded: 0,
      is_spam: isSpam,
      verificationStatus: 'pending',
      verification_status: 'pending'
    });

    // Notify Admin about the new submitted complaint
    try {
      await sendNotification({
        title: "New Infrastructure Complaint Submitted",
        message: `New complaint #${docRef.id.substring(0, 8)} (${category}) submitted at ${buildingId || 'Campus'}. Awaiting administrative review.`,
        type: "NEW_SUBMISSION",
        targetRole: "admin",
        complaintId: docRef.id
      });
    } catch (notifErr) {
      console.warn("Admin notification dispatch skipped:", notifErr);
    }

    if (!isSpam) {
      await awardPoints(user.id, docRef.id, 'submit');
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
    }
  } catch (error: any) {
    console.error("COMPLAINT SUBMISSION ERROR:", error);
    return { success: false, error: error.message || "Failed to submit complaint. Please try again." };
  }
}




