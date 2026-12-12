import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { ExamConfig, StudentResult } from "@/types/ljk";

export interface RenderedPdfPage {
  pageIndex: number;
  canvas: HTMLCanvasElement;
}

/**
 * Renders every page of an uploaded PDF file into offscreen HTMLCanvasElements
 * using the local pdf.js worker.
 */
export async function renderPdfToCanvases(
  file: File,
  onProgress?: (current: number, total: number) => void
): Promise<HTMLCanvasElement[]> {
  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const totalPages = pdf.numPages;
  const canvases: HTMLCanvasElement[] = [];

  for (let i = 1; i <= totalPages; i++) {
    onProgress?.(i, totalPages);
    const page = await pdf.getPage(i);
    const baseViewport = page.getViewport({ scale: 1 });
    // Target ~1240px width for crisp bubble detection without excessive memory
    const targetWidth = 1240;
    const scale = targetWidth / baseViewport.width;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) continue;

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas,
    }).promise;

    canvases.push(canvas);
  }

  return canvases;
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Exports all graded student results into a single downloadable PDF report.
 */
export async function exportResultsToPdf(
  config: ExamConfig,
  results: StudentResult[],
  includeItemAnalysis: boolean = true
): Promise<void> {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;

  // Load school logo if available
  const logoDataUrl = await loadImageAsDataUrl("/images/logo-mts.png");
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, "PNG", marginX, 10, 16, 16);
    } catch {
      // Ignore if image format unsupported
    }
  }

  // Official Kop Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("MTs TAHFIDZ AL LATHIFIYAH", pageWidth / 2, 15, { align: "center" });

  doc.setFontSize(11);
  doc.text("LAPORAN HASIL KOREKSI LEMBAR JAWABAN KOMPUTER (LJK)", pageWidth / 2, 21, {
    align: "center",
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(
    `${config.subject || "Mata Pelajaran"} — Kelas ${config.className || "-"}`,
    pageWidth / 2,
    26,
    { align: "center" }
  );

  // Divider line
  doc.setDrawColor(60, 60, 60);
  doc.setLineWidth(0.6);
  doc.line(marginX, 30, pageWidth - marginX, 30);

  // Metadata grid
  doc.setFontSize(9);
  const scores = results.map((r) => r.score);
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  const maxVal = scores.length ? Math.max(...scores) : 0;
  const minVal = scores.length ? Math.min(...scores) : 0;
  const passedCount = results.filter((r) => r.score >= config.passingGrade).length;

  doc.text(`Mata Pelajaran : ${config.subject || "-"}`, marginX, 36);
  doc.text(`Kelas                 : ${config.className || "-"}`, marginX, 41);
  doc.text(`Tanggal Ujian     : ${config.examDate || new Date().toISOString().slice(0, 10)}`, marginX, 46);

  const rightColX = pageWidth / 2 + 8;
  doc.text(`Jumlah Soal        : ${config.questionCount} soal (A-${String.fromCharCode(64 + config.optionCount)})`, rightColX, 36);
  doc.text(`KKM / Skala        : ${config.passingGrade} / ${config.maxScore}`, rightColX, 41);
  doc.text(
    `Statistik Kelas    : Rata-rata ${avg.toFixed(1)} | Tertinggi ${maxVal.toFixed(1)} | Terendah ${minVal.toFixed(1)} | Tuntas ${passedCount}/${results.length}`,
    marginX,
    52
  );

  // Student table
  const tableRows = results.map((r, idx) => {
    const hasTypedName = r.studentName.trim().length > 0;
    const statusText = r.score >= config.passingGrade ? "Tuntas" : "Belum";
    return [
      String(idx + 1),
      hasTypedName ? r.studentName.trim() : "",
      String(r.correctCount),
      String(r.wrongCount),
      String(r.blankCount),
      String(r.doubleCount),
      r.score.toFixed(1),
      statusText,
    ];
  });

  autoTable(doc, {
    startY: 57,
    margin: { left: marginX, right: marginX },
    head: [["No", "Nama Peserta", "Benar", "Salah", "Kosong", "Ganda", "Nilai", "Ket."]],
    body: tableRows,
    theme: "grid",
    styles: {
      fontSize: 8.5,
      cellPadding: 2,
      valign: "middle",
      minCellHeight: 11,
    },
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: 255,
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { halign: "center", cellWidth: 10 },
      1: { halign: "left", cellWidth: 66 },
      2: { halign: "center", cellWidth: 15 },
      3: { halign: "center", cellWidth: 15 },
      4: { halign: "center", cellWidth: 16 },
      5: { halign: "center", cellWidth: 15 },
      6: { halign: "center", cellWidth: 18, fontStyle: "bold" },
      7: { halign: "center", cellWidth: 22 },
    },
    didDrawCell: (data) => {
      // Embed handwritten name crop image if teacher left studentName empty
      if (data.section === "body" && data.column.index === 1) {
        const student = results[data.row.index];
        if (student && !student.studentName.trim() && student.nameCropDataUrl) {
          const pad = 1;
          const maxImgW = data.cell.width - pad * 2;
          const maxImgH = data.cell.height - pad * 2;
          // Aspect ratio of crop is roughly 3.8 : 1
          const imgW = Math.min(maxImgW, maxImgH * 3.8);
          const imgH = imgW / 3.8;
          const offsetY = data.cell.y + (data.cell.height - imgH) / 2;
          try {
            doc.addImage(
              student.nameCropDataUrl,
              "JPEG",
              data.cell.x + pad,
              offsetY,
              imgW,
              imgH
            );
          } catch {
            // Ignore image draw failure on individual cell
          }
        }
      }
    },
  });

  // Optional Item Analysis on next page
  if (includeItemAnalysis && results.length > 0) {
    doc.addPage();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("ANALISIS BUTIR SOAL", pageWidth / 2, 16, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(
      `${config.subject || "Mata Pelajaran"} — Kelas ${config.className || "-"} (${results.length} Peserta)`,
      pageWidth / 2,
      22,
      { align: "center" }
    );

    const itemRows = [];
    for (let q = 1; q <= config.questionCount; q++) {
      const key = config.answerKey[q - 1] || "-";
      const correctStudents = results.filter(
        (r) => r.questions[q - 1]?.status === "correct"
      ).length;
      const pct = ((correctStudents / results.length) * 100).toFixed(0);
      const difficulty =
        Number(pct) >= 75 ? "Mudah" : Number(pct) >= 40 ? "Sedang" : "Sulit";
      itemRows.push([String(q), key, String(correctStudents), `${pct}%`, difficulty]);
    }

    autoTable(doc, {
      startY: 28,
      margin: { left: marginX, right: marginX },
      head: [["No. Soal", "Kunci", "Jml Benar", "% Benar", "Kategori"]],
      body: itemRows,
      theme: "striped",
      styles: { fontSize: 8.5, halign: "center", cellPadding: 1.8 },
      headStyles: { fillColor: [30, 64, 175], textColor: 255, fontStyle: "bold" },
    });
  }

  const safeSubject = (config.subject || "LJK").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const safeClass = (config.className || "Kelas").replace(/[^a-zA-Z0-9_-]+/g, "_");
  doc.save(`Hasil_LJK_${safeSubject}_${safeClass}.pdf`);
}
