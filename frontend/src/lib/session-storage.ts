import { jsPDF } from "jspdf";

export interface CriterionEval {
  criterion: string;
  score: number;
  evidence: string;
  improvement?: string;
}

export interface QuestionReportEntry {
  question_number: number;
  question_id: string;
  question_title: string;
  question_text: string;
  candidate_transcript: string;
  overall_score: number;
  criteria?: CriterionEval[];
  strengths: string[];
  improvements: string[];
}

export interface FinalReportData {
  type: "session_completed";
  session_id: string;
  interview_type: string;
  level: string;
  target_role?: string | null;
  focus_topic?: string | null;
  duration_seconds: number;
  questions_answered: number;
  session_average: number;
  strengths: string[];
  top_improvements: string[];
  question_breakdown: QuestionReportEntry[];
  average_retrieval_ms: number;
  average_evaluation_ms: number;
}

export function formatCriterionLabel(raw: string): string {
  return raw
    .replaceAll("_", " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}m ${secs.toString().padStart(2, "0")}s`;
}

export function buildTextSummary(report: FinalReportData): string {
  const lines: string[] = [
    "InterviewPilot Session Report",
    `${report.interview_type.replaceAll("_", " ").toUpperCase()} | ${report.level.toUpperCase()}${
      report.target_role ? ` | ${report.target_role}` : ""
    }`,
    `Score: ${report.session_average} / 10 | ${report.questions_answered} Questions | ${formatDuration(
      report.duration_seconds
    )}`,
    "",
    "Strengths:",
    ...(report.strengths.length ? report.strengths.map((s) => `- ${s}`) : ["- None recorded"]),
    "",
    "Areas to Improve:",
    ...(report.top_improvements.length
      ? report.top_improvements.map((i) => `- ${i}`)
      : ["- None recorded"]),
    "",
    "Question Breakdown:",
    ...report.question_breakdown.map(
      (q) => `Q${q.question_number}. ${q.question_title}: ${q.overall_score}/10`
    ),
  ];
  return lines.join("\n");
}

export function downloadReportPdf(report: FinalReportData): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 0;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  doc.setFillColor(12, 12, 14);
  doc.rect(0, 0, pageWidth, 40, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(19);
  doc.text("InterviewPilot", margin, 17);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(180, 180, 184);
  doc.text("Interview Performance & Rubric Evaluation Report", margin, 24);

  const metaParts = [
    report.interview_type.replaceAll("_", " ").toUpperCase(),
    report.level.toUpperCase(),
    ...(report.target_role ? [report.target_role] : []),
    `${report.questions_answered} Questions`,
    formatDuration(report.duration_seconds),
    new Date().toLocaleDateString(),
  ];
  doc.setFontSize(8.5);
  doc.setTextColor(215, 215, 220);
  doc.text(metaParts.join("  |  "), margin, 33);

  doc.setFillColor(28, 28, 32);
  doc.setDrawColor(70, 70, 76);
  doc.roundedRect(pageWidth - margin - 34, 9, 34, 22, 2.5, 2.5, "FD");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(`${report.session_average}`, pageWidth - margin - 17, 21, {
    align: "center",
  });
  doc.setTextColor(175, 175, 180);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text("OUT OF 10", pageWidth - margin - 17, 27, { align: "center" });

  y = 50;

  const colGap = 6;
  const colWidth = (contentWidth - colGap) / 2;

  const strengthLines = (
    report.strengths.length ? report.strengths : ["No strengths recorded."]
  ).flatMap((item) => doc.splitTextToSize(`• ${item}`, colWidth - 8) as string[]);
  const improvementLines = (
    report.top_improvements.length
      ? report.top_improvements
      : ["No improvements recorded."]
  ).flatMap((item) => doc.splitTextToSize(`• ${item}`, colWidth - 8) as string[]);

  const summaryRows = Math.max(strengthLines.length, improvementLines.length);
  const summaryBoxHeight = Math.max(24, 14 + summaryRows * 4.6);

  ensureSpace(summaryBoxHeight + 6);

  doc.setFillColor(248, 248, 249);
  doc.setDrawColor(218, 218, 222);
  doc.roundedRect(margin, y, colWidth, summaryBoxHeight, 2, 2, "FD");
  doc.roundedRect(margin + colWidth + colGap, y, colWidth, summaryBoxHeight, 2, 2, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(20, 20, 22);
  doc.text("KEY STRENGTHS", margin + 4, y + 7);
  doc.text("AREAS TO IMPROVE", margin + colWidth + colGap + 4, y + 7);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(45, 45, 50);
  doc.text(strengthLines, margin + 4, y + 13);
  doc.text(improvementLines, margin + colWidth + colGap + 4, y + 13);

  y += summaryBoxHeight + 10;

  ensureSpace(12);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(18, 18, 20);
  doc.text("Question-by-Question Breakdown", margin, y);
  y += 6;

  if (report.question_breakdown.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 106);
    doc.text("No questions were answered during this session.", margin, y + 4);
  }

  for (const q of report.question_breakdown) {
    const qTextLines = q.question_text
      ? (doc.splitTextToSize(q.question_text, contentWidth - 8) as string[])
      : [];
    const ansLines = q.candidate_transcript
      ? (doc.splitTextToSize(
          `Your Answer: ${q.candidate_transcript}`,
          contentWidth - 8
        ) as string[])
      : [];

    ensureSpace(26 + qTextLines.length * 4.2 + ansLines.length * 4.2);

    doc.setFillColor(244, 244, 246);
    doc.setDrawColor(215, 215, 220);
    doc.roundedRect(margin, y, contentWidth, 10, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(18, 18, 20);
    doc.text(`Q${q.question_number}. ${q.question_title}`, margin + 4, y + 6.6);
    doc.text(`${q.overall_score} / 10`, pageWidth - margin - 4, y + 6.6, {
      align: "right",
    });

    y += 14;

    if (qTextLines.length) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8.8);
      doc.setTextColor(80, 80, 86);
      doc.text(qTextLines, margin + 2, y);
      y += qTextLines.length * 4.2 + 2;
    }

    if (ansLines.length) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.8);
      doc.setTextColor(40, 40, 44);
      doc.text(ansLines, margin + 2, y);
      y += ansLines.length * 4.2 + 3;
    }

    if (q.criteria && q.criteria.length > 0) {
      for (const c of q.criteria) {
        const evidenceText = c.improvement
          ? `${c.evidence} (Tip: ${c.improvement})`
          : c.evidence;
        const wrapped = doc.splitTextToSize(evidenceText, contentWidth - 48) as string[];
        const rowHeight = Math.max(7.5, wrapped.length * 4.1 + 3);

        ensureSpace(rowHeight + 2);

        doc.setDrawColor(230, 230, 234);
        doc.line(margin + 2, y - 1.5, pageWidth - margin - 2, y - 1.5);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.setTextColor(25, 25, 28);
        doc.text(formatCriterionLabel(c.criterion), margin + 2, y + 2.5);
        doc.text(`${c.score}/5`, margin + 42, y + 2.5, { align: "right" });

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.3);
        doc.setTextColor(70, 70, 76);
        doc.text(wrapped, margin + 46, y + 2.5);

        y += rowHeight;
      }
    }

    y += 6;
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(135, 135, 140);
    doc.text("Generated by InterviewPilot  |  Practice Evaluation Report", margin, pageHeight - 8);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8, {
      align: "right",
    });
  }

  const filename = `InterviewPilot-${report.interview_type}-${report.level}-Report.pdf`;
  doc.save(filename);
}
