"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  FileUp,
  Loader2,
  Move,
  RotateCcw,
  ScanLine,
  SlidersHorizontal,
  Wand2,
} from "lucide-react";
import { ExamConfig, GridCalibration, StudentResult } from "@/types/ljk";
import { autoDetectGrid, DEFAULT_CALIBRATION, evaluateSheet } from "@/lib/omr";
import { renderPdfToCanvases } from "@/lib/pdf";

interface StepScanUploadProps {
  config: ExamConfig;
  calibration: GridCalibration;
  onCalibrationChange: (cal: GridCalibration) => void;
  canvases: HTMLCanvasElement[];
  fileName: string;
  onCanvasesLoaded: (canvases: HTMLCanvasElement[], fileName: string) => void;
  onBack: () => void;
  onComplete: (results: StudentResult[]) => void;
}

type DragTarget =
  | { box: "grid" | "name"; mode: "move" | "resize"; startX: number; startY: number; initial: GridCalibration }
  | null;

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

export default function StepScanUpload({
  config,
  calibration,
  onCalibrationChange,
  canvases,
  fileName,
  onCanvasesLoaded,
  onBack,
  onComplete,
}: StepScanUploadProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isLoadingPdf, setIsLoadingPdf] = useState(false);
  const [loadProgress, setLoadProgress] = useState({ current: 0, total: 0 });
  const [isGrading, setIsGrading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [autoDetectedNote, setAutoDetectedNote] = useState("");
  const [activeTab, setActiveTab] = useState<"grid" | "name">("grid");
  const [previewPageIdx, setPreviewPageIdx] = useState(0);
  const [dragState, setDragState] = useState<DragTarget>(null);
  const [cursorStyle, setCursorStyle] = useState<string>("default");

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setErrorMsg("Mohon pilih file berformat PDF.");
      return;
    }

    setErrorMsg("");
    setIsLoadingPdf(true);
    setLoadProgress({ current: 0, total: 0 });

    try {
      const rendered = await renderPdfToCanvases(file, (current, total) => {
        setLoadProgress({ current, total });
      });

      if (rendered.length === 0) {
        setErrorMsg("PDF tidak memiliki halaman yang dapat dibaca.");
        setIsLoadingPdf(false);
        return;
      }

      const firstCtx = rendered[0].getContext("2d", { willReadFrequently: true });
      if (firstCtx) {
        const imgData = firstCtx.getImageData(0, 0, rendered[0].width, rendered[0].height);
        const { calibration: detectedCal, detected } = autoDetectGrid(imgData, calibration);
        onCalibrationChange(detectedCal);
        setAutoDetectedNote(
          detected
            ? "Area LJK terdeteksi otomatis. Anda dapat menggeser atau mengubah ukuran kotak langsung di gambar."
            : "Silakan geser dan ubah ukuran kotak Nama & Kotak Jawaban langsung pada pratinjau agar pas dengan LJK."
        );
      }

      onCanvasesLoaded(rendered, file.name);
      setPreviewPageIdx(0);
    } catch (err) {
      console.error(err);
      setErrorMsg("Gagal membaca file PDF. Pastikan file tidak terkunci password atau rusak.");
    } finally {
      setIsLoadingPdf(false);
    }
  };

  // Draw selected preview page + interactive boxes & live bubble overlays
  useEffect(() => {
    const preview = previewCanvasRef.current;
    if (!preview || canvases.length === 0) return;

    const safeIdx = Math.min(previewPageIdx, canvases.length - 1);
    const src = canvases[safeIdx];
    const sample = evaluateSheet(src, safeIdx, config, calibration);

    // Draw the (possibly auto-deskewed) page image when in auto mode
    const img = new Image();
    img.onload = () => {
      preview.width = img.width;
      preview.height = img.height;
      const ctx = preview.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, preview.width, preview.height);
      ctx.drawImage(img, 0, 0);

      // 1 & 2. Draw manual drag boxes only when in manual mode
      if (!calibration.autoAlignPerPage) {
        const nx = calibration.nameBoxX * preview.width;
        const ny = calibration.nameBoxY * preview.height;
        const nw = calibration.nameBoxW * preview.width;
        const nh = calibration.nameBoxH * preview.height;

        ctx.save();
        ctx.fillStyle = "rgba(245, 158, 11, 0.08)";
        ctx.fillRect(nx, ny, nw, nh);
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 5]);
        ctx.strokeRect(nx, ny, nw, nh);
        ctx.setLineDash([]);
        ctx.fillStyle = "#d97706";
        ctx.font = "bold 16px sans-serif";
        ctx.fillText("Kotak Nama (geser)", nx + 6, Math.max(18, ny - 6));
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(nx + nw - 14, ny + nh - 14, 14, 14);
        ctx.restore();

        const gx = calibration.gridX * preview.width;
        const gy = calibration.gridY * preview.height;
        const gw = calibration.gridW * preview.width;
        const gh = calibration.gridH * preview.height;

        ctx.save();
        ctx.fillStyle = "rgba(37, 99, 235, 0.05)";
        ctx.fillRect(gx, gy, gw, gh);
        ctx.strokeStyle = "rgba(37, 99, 235, 0.85)";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(gx, gy, gw, gh);
        ctx.fillStyle = "#1d4ed8";
        ctx.font = "bold 16px sans-serif";
        ctx.fillText("Grid Jawaban (geser)", gx + 6, Math.max(18, gy - 6));
        ctx.fillStyle = "#2563eb";
        ctx.fillRect(gx + gw - 14, gy + gh - 14, 14, 14);
        ctx.restore();
      }

      // 3. Draw each bubble overlay
      for (const b of sample.bubbles) {
        ctx.beginPath();
        ctx.arc(b.cx, b.cy, b.r, 0, Math.PI * 2);
        if (b.isMarked) {
          ctx.fillStyle = "rgba(16, 185, 129, 0.35)";
          ctx.strokeStyle = "#059669";
          ctx.lineWidth = 2.5;
          ctx.fill();
        } else {
          ctx.strokeStyle = "rgba(59, 130, 246, 0.55)";
          ctx.lineWidth = 1.4;
        }
        ctx.stroke();
      }
    };
    img.src = sample.pageImageDataUrl;
  }, [canvases, previewPageIdx, calibration, config]);

  // Convert pointer event to normalized 0..1 coordinates on canvas
  const getNormalizedCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const hitTestBox = (nx: number, ny: number) => {
    const handlePad = 0.028;

    // Check Grid resize handle
    if (
      Math.abs(nx - (calibration.gridX + calibration.gridW)) <= handlePad &&
      Math.abs(ny - (calibration.gridY + calibration.gridH)) <= handlePad
    ) {
      return { box: "grid" as const, mode: "resize" as const };
    }
    // Check Name resize handle
    if (
      Math.abs(nx - (calibration.nameBoxX + calibration.nameBoxW)) <= handlePad &&
      Math.abs(ny - (calibration.nameBoxY + calibration.nameBoxH)) <= handlePad
    ) {
      return { box: "name" as const, mode: "resize" as const };
    }
    // Check inside Name box
    if (
      nx >= calibration.nameBoxX &&
      nx <= calibration.nameBoxX + calibration.nameBoxW &&
      ny >= calibration.nameBoxY &&
      ny <= calibration.nameBoxY + calibration.nameBoxH
    ) {
      return { box: "name" as const, mode: "move" as const };
    }
    // Check inside Grid box
    if (
      nx >= calibration.gridX &&
      nx <= calibration.gridX + calibration.gridW &&
      ny >= calibration.gridY &&
      ny <= calibration.gridY + calibration.gridH
    ) {
      return { box: "grid" as const, mode: "move" as const };
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (calibration.autoAlignPerPage) return;
    const { x, y } = getNormalizedCoords(e);
    const hit = hitTestBox(x, y);
    if (!hit) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveTab(hit.box);
    setDragState({
      box: hit.box,
      mode: hit.mode,
      startX: x,
      startY: y,
      initial: { ...calibration },
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (calibration.autoAlignPerPage) {
      setCursorStyle("default");
      return;
    }
    const { x, y } = getNormalizedCoords(e);

    if (!dragState) {
      const hit = hitTestBox(x, y);
      if (!hit) setCursorStyle("default");
      else if (hit.mode === "resize") setCursorStyle("nwse-resize");
      else setCursorStyle("move");
      return;
    }

    const dx = x - dragState.startX;
    const dy = y - dragState.startY;
    const init = dragState.initial;

    if (dragState.box === "grid") {
      if (dragState.mode === "move") {
        onCalibrationChange({
          ...calibration,
          gridX: Number(clamp(init.gridX + dx, 0, 1 - init.gridW).toFixed(4)),
          gridY: Number(clamp(init.gridY + dy, 0, 1 - init.gridH).toFixed(4)),
        });
      } else {
        onCalibrationChange({
          ...calibration,
          gridW: Number(clamp(init.gridW + dx, 0.08, 1 - init.gridX).toFixed(4)),
          gridH: Number(clamp(init.gridH + dy, 0.05, 1 - init.gridY).toFixed(4)),
        });
      }
    } else {
      if (dragState.mode === "move") {
        onCalibrationChange({
          ...calibration,
          nameBoxX: Number(clamp(init.nameBoxX + dx, 0, 1 - init.nameBoxW).toFixed(4)),
          nameBoxY: Number(clamp(init.nameBoxY + dy, 0, 1 - init.nameBoxH).toFixed(4)),
        });
      } else {
        onCalibrationChange({
          ...calibration,
          nameBoxW: Number(clamp(init.nameBoxW + dx, 0.06, 1 - init.nameBoxX).toFixed(4)),
          nameBoxH: Number(clamp(init.nameBoxH + dy, 0.02, 1 - init.nameBoxY).toFixed(4)),
        });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragState) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragState(null);
    }
  };

  const handleAutoDetectClick = () => {
    if (canvases.length === 0) return;
    const ctx = canvases[0].getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const imgData = ctx.getImageData(0, 0, canvases[0].width, canvases[0].height);
    const { calibration: detectedCal, detected } = autoDetectGrid(imgData, DEFAULT_CALIBRATION);
    onCalibrationChange(detectedCal);
    setAutoDetectedNote(
      detected
        ? "Deteksi otomatis berhasil menyelaraskan kotak jawaban."
        : "Garis tepi tidak terdeteksi otomatis; silakan geser kotak langsung pada gambar."
    );
  };

  const handleGradeAll = () => {
    if (canvases.length === 0) return;
    setIsGrading(true);

    setTimeout(() => {
      try {
        const results = canvases.map((canvas, idx) =>
          evaluateSheet(canvas, idx, config, calibration)
        );
        onComplete(results);
      } finally {
        setIsGrading(false);
      }
    }, 50);
  };

  return (
    <div className="space-y-6">
      {/* Upload Dropzone */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
          <div>
            <h2 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
              Upload File PDF Lembar Jawaban
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Pilih 1 file PDF yang berisi seluruh lembar jawaban siswa untuk mapel{" "}
              <strong className="text-slate-800">{config.subject}</strong>
              {config.className ? ` kelas ${config.className}` : ""}.
            </p>
          </div>
          {canvases.length > 0 && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <FileUp className="h-3.5 w-3.5" />
              Ganti File PDF
            </button>
          )}
        </div>
        <div className="p-6">

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => handleFileSelected(e.target.files?.[0])}
        />

        {canvases.length === 0 && !isLoadingPdf && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFileSelected(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-14 text-center transition hover:border-blue-500 hover:bg-blue-50/40"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-600">
              <FileUp className="h-7 w-7" />
            </div>
            <p className="mt-4 text-sm font-semibold text-slate-800">
              Klik untuk memilih file PDF atau seret ke sini
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Unggah 1 file PDF berisi seluruh lembar jawaban siswa dalam satu kelas.
            </p>
          </div>
        )}

        {isLoadingPdf && (
          <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 py-12">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <p className="mt-3 text-sm font-medium text-slate-700">
              Membaca halaman PDF...{" "}
              {loadProgress.total > 0
                ? `(${loadProgress.current} / ${loadProgress.total} halaman)`
                : ""}
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}
        </div>
      </section>

      {/* Calibration & Preview */}
      {canvases.length > 0 && !isLoadingPdf && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <ScanLine className="h-5 w-5 text-blue-600" />
                Pratinjau Deteksi LJK — {fileName} ({canvases.length} lembar)
              </h3>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                <Move className="h-3.5 w-3.5 text-blue-600" />
                {calibration.autoAlignPerPage
                  ? "Mode Otomatis Cerdas aktif: posisi baris, bulatan A-B-C-D, dan kemiringan kertas dideteksi otomatis di setiap lembar."
                  : autoDetectedNote ||
                    "Mode Manual: seret kotak langsung di gambar atau atur slider di samping."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onCalibrationChange({
                    ...calibration,
                    autoAlignPerPage: !calibration.autoAlignPerPage,
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  calibration.autoAlignPerPage
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Wand2 className="h-3.5 w-3.5" />
                {calibration.autoAlignPerPage
                  ? "Otomatis Cerdas: AKTIF"
                  : "Aktifkan Otomatis Cerdas"}
              </button>
              {!calibration.autoAlignPerPage && (
                <>
                  <button
                    type="button"
                    onClick={handleAutoDetectClick}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Deteksi Sekali
                  </button>
                  <button
                    type="button"
                    onClick={() => onCalibrationChange(DEFAULT_CALIBRATION)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Interactive Preview Canvas */}
            <div className="lg:col-span-8">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                <canvas
                  ref={previewCanvasRef}
                  style={{ cursor: cursorStyle, touchAction: "none" }}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="h-auto w-full select-none object-contain"
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full bg-emerald-500/40 ring-2 ring-emerald-600" />
                    Terdeteksi Dihitamkan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-3 w-3 rounded-full ring-2 ring-blue-500/70" />
                    Kosong
                  </span>
                  {!calibration.autoAlignPerPage && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-4 border-2 border-dashed border-amber-500" />
                      Kotak Nama Peserta
                    </span>
                  )}
                </div>

                {canvases.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={previewPageIdx === 0}
                      onClick={() => setPreviewPageIdx((p) => Math.max(0, p - 1))}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      &lsaquo; Prev
                    </button>
                    <span className="px-2 font-medium text-slate-700">
                      Halaman {previewPageIdx + 1} / {canvases.length}
                    </span>
                    <button
                      type="button"
                      disabled={previewPageIdx >= canvases.length - 1}
                      onClick={() =>
                        setPreviewPageIdx((p) => Math.min(canvases.length - 1, p + 1))
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next &rsaquo;
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Calibration Panel */}
            <div className="lg:col-span-4 space-y-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <SlidersHorizontal className="h-4 w-4 text-blue-600" />
                {calibration.autoAlignPerPage ? "Deteksi Otomatis Cerdas" : "Penyesuaian Manual"}
              </div>

              {calibration.autoAlignPerPage ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs leading-relaxed text-emerald-900">
                    Sistem otomatis mencari garis tabel LJK, meluruskan kemiringan kertas, dan
                    mengunci posisi bulatan <strong>A B C D</strong> serta{" "}
                    <strong>Kotak Nama</strong> di setiap halaman—baik ukuran A5 maupun A4/Legal.
                  </div>

                  <SliderControl
                    label="Sensitivitas Hitam (Pensil)"
                    value={calibration.fillThreshold}
                    min={0.22}
                    max={0.6}
                    step={0.01}
                    onChange={(v) => onCalibrationChange({ ...calibration, fillThreshold: v })}
                  />

                  <button
                    type="button"
                    onClick={() =>
                      onCalibrationChange({ ...calibration, autoAlignPerPage: false })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Beralih ke Mode Geser Manual (Jika Perlu)
                  </button>
                </div>
              ) : (
                <>
                  {/* Tabs: Grid Jawaban vs Kotak Nama */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/70 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("grid")}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                    activeTab === "grid"
                      ? "bg-white text-blue-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Grid Jawaban
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("name")}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                    activeTab === "name"
                      ? "bg-white text-amber-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Kotak Nama
                </button>
              </div>

              {activeTab === "grid" ? (
                <div className="space-y-3.5">
                  <SliderControl
                    label="Posisi Kiri / Kanan (X)"
                    value={calibration.gridX}
                    min={0}
                    max={0.92}
                    step={0.002}
                    onChange={(v) => onCalibrationChange({ ...calibration, gridX: v })}
                  />
                  <SliderControl
                    label="Posisi Atas / Bawah (Y)"
                    value={calibration.gridY}
                    min={0}
                    max={0.92}
                    step={0.002}
                    onChange={(v) => onCalibrationChange({ ...calibration, gridY: v })}
                  />
                  <SliderControl
                    label="Lebar Grid"
                    value={calibration.gridW}
                    min={0.08}
                    max={1}
                    step={0.002}
                    onChange={(v) => onCalibrationChange({ ...calibration, gridW: v })}
                  />
                  <SliderControl
                    label="Tinggi Grid"
                    value={calibration.gridH}
                    min={0.05}
                    max={1}
                    step={0.002}
                    onChange={(v) => onCalibrationChange({ ...calibration, gridH: v })}
                  />
                  <SliderControl
                    label="Ukuran Bulatan (Radius)"
                    value={calibration.bubbleRadius}
                    min={0.003}
                    max={0.03}
                    step={0.0005}
                    onChange={(v) => onCalibrationChange({ ...calibration, bubbleRadius: v })}
                  />
                  <SliderControl
                    label="Jarak Awal Bulatan A"
                    value={calibration.bubbleStartOffset}
                    min={0.05}
                    max={0.45}
                    step={0.005}
                    onChange={(v) =>
                      onCalibrationChange({ ...calibration, bubbleStartOffset: v })
                    }
                  />
                  <SliderControl
                    label="Jarak Antar Opsi (A-B-C-D)"
                    value={calibration.optionSpacing}
                    min={0.05}
                    max={0.25}
                    step={0.002}
                    onChange={(v) => onCalibrationChange({ ...calibration, optionSpacing: v })}
                  />
                  <SliderControl
                    label="Jarak Blok 1–5 & 6–10"
                    value={calibration.blockGapRatio}
                    min={0}
                    max={2}
                    step={0.05}
                    onChange={(v) => onCalibrationChange({ ...calibration, blockGapRatio: v })}
                  />
                  <SliderControl
                    label="Sensitivitas Hitam"
                    value={calibration.fillThreshold}
                    min={0.18}
                    max={0.65}
                    step={0.01}
                    onChange={(v) => onCalibrationChange({ ...calibration, fillThreshold: v })}
                  />
                </div>
              ) : (
                <div className="space-y-3.5">
                  <SliderControl
                    label="Posisi Kiri / Kanan (X)"
                    value={calibration.nameBoxX}
                    min={0}
                    max={0.94}
                    step={0.002}
                    onChange={(v) => onCalibrationChange({ ...calibration, nameBoxX: v })}
                  />
                  <SliderControl
                    label="Posisi Atas / Bawah (Y)"
                    value={calibration.nameBoxY}
                    min={0}
                    max={0.96}
                    step={0.002}
                    onChange={(v) => onCalibrationChange({ ...calibration, nameBoxY: v })}
                  />
                  <SliderControl
                    label="Lebar Kotak Nama"
                    value={calibration.nameBoxW}
                    min={0.05}
                    max={1}
                    step={0.002}
                    onChange={(v) => onCalibrationChange({ ...calibration, nameBoxW: v })}
                  />
                  <SliderControl
                    label="Tinggi Kotak Nama"
                    value={calibration.nameBoxH}
                    min={0.02}
                    max={0.5}
                    step={0.002}
                    onChange={(v) => onCalibrationChange({ ...calibration, nameBoxH: v })}
                  />
                </div>
              )}
                </>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Navigation Footer */}
      <div className="flex flex-col-reverse gap-3 rounded-xl border border-slate-200 bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:w-auto sm:py-2 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Kunci Jawaban
        </button>

        <button
          type="button"
          disabled={canvases.length === 0 || isLoadingPdf || isGrading}
          onClick={handleGradeAll}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 sm:w-auto sm:text-sm"
        >
          {isGrading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Mengkoreksi {canvases.length} Lembar...
            </>
          ) : (
            <>
              Koreksi Semua ({canvases.length} Lembar)
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">{label}</span>
        <span className="font-mono text-slate-500">{value.toFixed(3)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-blue-600"
      />
    </div>
  );
}
