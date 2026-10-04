import { jsPDF } from "jspdf";

export function generateWorkOrderPDF(complaint: any, technician: any, building: any, room: any): jsPDF {
  const doc = new jsPDF();
  let yPos = 20;

  // HEADER
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(30, 58, 138); // Dark blue
  doc.text("SYNAPSEOS WORK ORDER", 20, yPos);
  
  yPos += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139); // Slate 500
  doc.text("SynapseOS Campus Infrastructure Management", 20, yPos);
  
  yPos += 6;
  doc.setDrawColor(203, 213, 225); // Slate 300
  doc.line(20, yPos, 190, yPos);
  
  yPos += 10;
  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42); // Slate 900
  doc.text(`Work Order ID: WO-${(complaint.id || "").substring(0, 8).toUpperCase()}`, 20, yPos);
  doc.setFont("helvetica", "normal");
  doc.text(`Generated Date: ${new Date().toLocaleString()}`, 20, yPos + 6);

  yPos += 20;

  // ISSUE DETAILS SECTION
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("ISSUE DETAILS", 20, yPos);
  
  yPos += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  
  const details = [
    `Complaint ID: ${complaint.id}`,
    `Category: ${complaint.category || 'N/A'}`,
    `Severity: ${complaint.severity || 'N/A'}`,
    `Priority: ${complaint.priority_score || 'N/A'}`,
    `Reported By: ${complaint.reporter_name || 'N/A'}`,
    `Reported On: ${new Date(complaint.created_at || complaint.createdAt).toLocaleString()}`,
    `Location: ${building?.name || 'Unknown'} -> Floor ${room?.floor_number || '?'} -> Room ${room?.room_number || '?'}`
  ];

  details.forEach(detail => {
    doc.text(detail, 20, yPos);
    yPos += 6;
  });

  yPos += 10;

  // DESCRIPTION BOX
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("DESCRIPTION", 20, yPos);
  
  yPos += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const splitDescription = doc.splitTextToSize(complaint.description || "No description provided.", 160);
  
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  const boxHeight = (splitDescription.length * 5) + 10;
  doc.rect(20, yPos, 170, boxHeight, "FD");
  doc.text(splitDescription, 25, yPos + 8);

  yPos += boxHeight + 15;

  // AI ANALYSIS SECTION
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("AI ANALYSIS", 20, yPos);
  
  yPos += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Detected Object: ${complaint.ai_detected_object || 'N/A'}`, 20, yPos);
  doc.text(`Confidence: ${complaint.ai_confidence ? (complaint.ai_confidence * 100).toFixed(1) + '%' : 'N/A'}`, 20, yPos + 6);
  
  yPos += 14;
  const splitReasoning = doc.splitTextToSize(`AI Reasoning: ${complaint.ai_reasoning || 'N/A'}`, 170);
  doc.text(splitReasoning, 20, yPos);
  yPos += (splitReasoning.length * 5) + 10;

  // ASSIGNED TECHNICIAN
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("ASSIGNED TECHNICIAN", 20, yPos);
  
  yPos += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Name: ${technician?.full_name || technician?.name || 'N/A'}`, 20, yPos);
  doc.text(`Department: ${technician?.department || 'N/A'}`, 20, yPos + 6);
  doc.text(`Contact: ${technician?.phone || 'Not provided'}`, 20, yPos + 12);

  yPos += 22;

  // SLA
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("SLA & DEADLINE", 20, yPos);
  
  yPos += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  
  if (complaint.sla_deadline) {
    const deadline = new Date(complaint.sla_deadline);
    const now = new Date();
    const diffMs = deadline.getTime() - now.getTime();
    
    let timeRemaining = "Expired";
    if (diffMs > 0) {
      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      timeRemaining = `${hours}h ${mins}m`;
    }

    doc.text(`Deadline: ${deadline.toLocaleString()}`, 20, yPos);
    doc.text(`Time Remaining: ${timeRemaining}`, 20, yPos + 6);
  } else {
    doc.text("Deadline: Not set", 20, yPos);
  }

  // FOOTER
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184); // Slate 400
  doc.text("This work order was generated automatically by SynapseOS.", 20, 280);
  doc.text("Page 1", 185, 280);

  return doc;
}
