import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { ExamConfig, StudentResult } from "@/types/ljk";

export interface PdfExportOptions {
  includeItemAnalysis?: boolean;
  includeStudentDetails?: boolean;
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
 * Exports all graded student results into a single downloadable PDF report,
 * including summary table, per-student answer details (highlighting GANDA/KOSONG),
 * and optional item analysis.
 */
export async function exportResultsToPdf(
  config: ExamConfig,
  results: StudentResult[],
  options: PdfExportOptions = {}
): Promise<void> {
  const { includeItemAnalysis = true, includeStudentDetails = true } = options;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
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
  doc.text(
    `Tanggal Ujian     : ${config.examDate || new Date().toISOString().slice(0, 10)}`,
    marginX,
    46
  );

  const rightColX = pageWidth / 2 + 8;
  doc.text(
    `Jumlah Soal        : ${config.questionCount} soal (A-${String.fromCharCode(64 + config.optionCount)})`,
    rightColX,
    36
  );
  doc.text(`KKM / Skala        : ${config.passingGrade} / ${config.maxScore}`, rightColX, 41);
  doc.text(
    `Statistik Kelas    : Rata-rata ${avg.toFixed(1)} | Tertinggi ${maxVal.toFixed(1)} | Terendah ${minVal.toFixed(1)} | Tuntas ${passedCount}/${results.length}`,
    marginX,
    52
  );

  // 1. Summary Table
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
      if (data.section === "body" && data.column.index === 1) {
        const student = results[data.row.index];
        if (student && !student.studentName.trim() && student.nameCropDataUrl) {
          const pad = 1;
          const maxImgW = data.cell.width - pad * 2;
          const maxImgH = data.cell.height - pad * 2;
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

  // 2. Per-Student Answer Details (so teacher can see exact GANDA / KOSONG / SALAH numbers)
  if (includeStudentDetails && results.length > 0) {
    doc.addPage();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("DETAIL JAWABAN PER SISWA", pageWidth / 2, 15, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      `Kunci Jawaban & Status per Nomor (Hijau = Benar, Merah = Salah, Kuning = GANDA / Cek Manual, Abu = Kosong)`,
      pageWidth / 2,
      20.5,
      { align: "center" }
    );

    let cursorY = 26;

    for (let idx = 0; idx < results.length; idx++) {
      const student = results[idx];
      const colsPerRow = 10;
      const rowCount = Math.ceil(config.questionCount / colsPerRow);
      const estimatedBlockH = 18 + rowCount * 7.5 + 10;

      if (cursorY + estimatedBlockH > pageHeight - 14) {
        doc.addPage();
        cursorY = 16;
      }

      // Student header strip
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(marginX, cursorY, pageWidth - marginX * 2, 12, 1.5, 1.5, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      const label = student.studentName.trim()
        ? `${idx + 1}. ${student.studentName.trim()}`
        : `Peserta #${idx + 1}`;
      doc.text(label, marginX + 3, cursorY + 7.5);

      // Embed cropped name image if name not typed
      if (!student.studentName.trim() && student.nameCropDataUrl) {
        try {
          doc.addImage(student.nameCropDataUrl, "JPEG", marginX + 26, cursorY + 1.2, 36, 9.5);
        } catch {
          // Ignore
        }
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.text(
        `Benar: ${student.correctCount}  |  Salah: ${student.wrongCount}  |  Kosong: ${student.blankCount}  |  Ganda: ${student.doubleCount}  |  Nilai: ${student.score.toFixed(1)}`,
        pageWidth - marginX - 3,
        cursorY + 7.5,
        { align: "right" }
      );

      // Build compact 10-column grid of answers
      const detailBody: string[][] = [];
      for (let r = 0; r < rowCount; r++) {
        const rowCells: string[] = [];
        for (let c = 0; c < colsPerRow; c++) {
          const qNum = r * colsPerRow + c + 1;
          if (qNum > config.questionCount) {
            rowCells.push("");
            continue;
          }
          const q = student.questions[qNum - 1];
          const ans = q ? (q.manualOverride ?? q.detected) : "KOSONG";
          const key = config.answerKey[qNum - 1] || "-";
          if (ans === "GANDA") {
            rowCells.push(`${qNum}: GANDA\n(K:${key})`);
          } else if (ans === "KOSONG") {
            rowCells.push(`${qNum}: -\n(K:${key})`);
          } else if (q?.status === "correct") {
            rowCells.push(`${qNum}: ${ans}`);
          } else {
            rowCells.push(`${qNum}: ${ans}\n(K:${key})`);
          }
        }
        detailBody.push(rowCells);
      }

      autoTable(doc, {
        startY: cursorY + 13.5,
        margin: { left: marginX, right: marginX },
        body: detailBody,
        theme: "grid",
        styles: {
          fontSize: 6.8,
          cellPadding: 1.2,
          halign: "center",
          valign: "middle",
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
        },
        didParseCell: (data) => {
          if (data.section !== "body") return;
          const qNum = data.row.index * colsPerRow + data.column.index + 1;
          if (qNum > config.questionCount) return;
          const q = student.questions[qNum - 1];
          if (!q) return;

          if (q.status === "correct") {
            data.cell.styles.fillColor = [236, 253, 245];
            data.cell.styles.textColor = [6, 95, 70];
          } else if (q.status === "double") {
            data.cell.styles.fillColor = [254, 243, 199];
            data.cell.styles.textColor = [146, 64, 14];
            data.cell.styles.fontStyle = "bold";
          } else if (q.status === "blank") {
            data.cell.styles.fillColor = [248, 250, 252];
            data.cell.styles.textColor = [100, 116, 139];
          } else {
            data.cell.styles.fillColor = [254, 242, 242];
            data.cell.styles.textColor = [153, 27, 27];
          }
        },
      });

      const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY ?? cursorY + 25;

      // Explicit callout of GANDA and KOSONG question numbers
      const doubleNums = student.questions
        .filter((q) => q.status === "double")
        .map((q) => q.questionNumber);
      const blankNums = student.questions
        .filter((q) => q.status === "blank")
        .map((q) => q.questionNumber);

      doc.setFontSize(7.8);
      if (doubleNums.length > 0 || blankNums.length > 0) {
        const parts: string[] = [];
        if (doubleNums.length > 0) {
          parts.push(`Nomor Ganda (Cek Manual): ${doubleNums.join(", ")}`);
        }
        if (blankNums.length > 0) {
          parts.push(`Nomor Kosong: ${blankNums.join(", ")}`);
        }
        doc.setFont("helvetica", "bold");
        doc.setTextColor(doubleNums.length > 0 ? 180 : 100, doubleNums.length > 0 ? 83 : 116, 9);
        doc.text(parts.join("   |   "), marginX, finalY + 4.2);
        cursorY = finalY + 9;
      } else {
        cursorY = finalY + 6;
      }
      doc.setTextColor(0, 0, 0);
    }
  }

  // 3. Optional Item Analysis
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
