"use client";

import React, { useState, useSyncExternalStore } from "react";
import { BookOpen, Check, ClipboardList, FileCheck2, Laptop, ScanLine, X } from "lucide-react";
import { AnswerOption, ExamConfig, GridCalibration, StudentResult } from "@/types/ljk";
import { DEFAULT_CALIBRATION, recalculateStudentResult } from "@/lib/omr";
import StepExamSetup from "@/components/StepExamSetup";
import StepScanUpload from "@/components/StepScanUpload";
import StepResults from "@/components/StepResults";
import GuideModal from "@/components/GuideModal";

const GUIDE_STORAGE_KEY = "ljk_hide_guide_v1";

const INITIAL_CONFIG = (): ExamConfig => ({
  subject: "",
  className: "",
  examDate: "",
  questionCount: 40,
  optionCount: 4,
  maxScore: 100,
  passingGrade: 75,
  answerKey: Array(40).fill(""),
});

export default function HomePage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [config, setConfig] = useState<ExamConfig>(INITIAL_CONFIG);
  const [calibration, setCalibration] = useState<GridCalibration>(DEFAULT_CALIBRATION);
  const [canvases, setCanvases] = useState<HTMLCanvasElement[]>([]);
  const [fileName, setFileName] = useState("");
  const [results, setResults] = useState<StudentResult[]>([]);
  const [hideLaptopAlert, setHideLaptopAlert] = useState(false);

  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const [guideOverride, setGuideOverride] = useState<boolean | null>(null);
  const showGuide =
    guideOverride !== null
      ? guideOverride
      : isClient && localStorage.getItem(GUIDE_STORAGE_KEY) !== "1";

  const handleCloseGuide = (dontShowAgain: boolean) => {
    if (dontShowAgain && typeof window !== "undefined") {
      localStorage.setItem(GUIDE_STORAGE_KEY, "1");
    }
    setGuideOverride(false);
  };

  const handleUpdateStudentName = (pageIndex: number, name: string) => {
    setResults((prev) =>
      prev.map((r) => (r.pageIndex === pageIndex ? { ...r, studentName: name } : r))
    );
  };

  const handleOverrideAnswer = (
    pageIndex: number,
    questionNumber: number,
    override: AnswerOption | "KOSONG" | undefined
  ) => {
    setResults((prev) =>
      prev.map((r) => {
        if (r.pageIndex !== pageIndex) return r;
        const updatedQuestions = r.questions.map((q) =>
          q.questionNumber === questionNumber ? { ...q, manualOverride: override } : q
        );
        return recalculateStudentResult({ ...r, questions: updatedQuestions }, config);
      })
    );
  };

  const handleResetAll = () => {
    setConfig(INITIAL_CONFIG());
    setCalibration(DEFAULT_CALIBRATION);
    setCanvases([]);
    setFileName("");
    setResults([]);
    setStep(1);
  };

  const steps = [
    { num: 1, code: "01", title: "Mapel & Kunci", icon: ClipboardList },
    { num: 2, code: "02", title: "Upload & Deteksi", icon: ScanLine },
    { num: 3, code: "03", title: "Hasil & Ekspor", icon: FileCheck2 },
  ] as const;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Enterprise Topbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-mts.png"
              alt="Logo MTs Tahfidz Al Lathifiyah"
              className="h-10 w-10 object-contain"
            />
            <div className="leading-tight">
              <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                MTs Tahfidz Al Lathifiyah
              </h1>
              <p className="text-[11px] font-medium text-slate-500">
                Sistem Koreksi Lembar Jawaban Komputer
              </p>
            </div>
          </div>

          {/* Stepper & Guide */}
          <div className="flex flex-wrap items-center gap-2.5">
            <nav
              aria-label="Tahapan koreksi"
              className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
            >
              {steps.map((s, idx) => {
                const Icon = s.icon;
                const isDone = step > s.num;
                const isCurrent = step === s.num;
                return (
                  <React.Fragment key={s.num}>
                    <button
                      type="button"
                      disabled={
                        s.num > step &&
                        results.length === 0 &&
                        (s.num === 3 || canvases.length === 0)
                      }
                      onClick={() => {
                        if (s.num <= step) setStep(s.num);
                      }}
                      className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                        isCurrent
                          ? "bg-slate-900 text-white shadow-xs"
                          : isDone
                          ? "bg-white text-emerald-700 ring-1 ring-slate-200 hover:bg-emerald-50"
                          : "text-slate-400"
                      }`}
                    >
                      {isDone ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Icon className="h-3.5 w-3.5" />
                      )}
                      <span className="hidden md:inline">{s.title}</span>
                      <span className="font-mono text-[11px] md:hidden">{s.code}</span>
                    </button>
                    {idx < steps.length - 1 && (
                      <div className="mx-1 hidden h-3.5 w-px bg-slate-200 md:block" />
                    )}
                  </React.Fragment>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => setGuideOverride(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <BookOpen className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Panduan</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-6 sm:py-8">
        {/* Laptop Recommendation Banner (shown on mobile & small tablets) */}
        {!hideLaptopAlert && (
          <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/90 px-4 py-3 text-xs text-blue-950 lg:hidden">
            <div className="flex items-start gap-2.5">
              <Laptop className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <p className="leading-relaxed">
                <strong className="font-semibold">Rekomendasi:</strong> Gunakan{" "}
                <strong>laptop atau komputer</strong> untuk pengalaman terbaik dan tampilan lebih
                leluasa saat memeriksa lembar jawaban LJK.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHideLaptopAlert(true)}
              aria-label="Tutup pemberitahuan"
              className="rounded-md p-1 text-blue-700 transition hover:bg-blue-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {step === 1 && (
          <StepExamSetup
            config={config}
            onChange={(next) => {
              setConfig(next);
              if (results.length > 0) {
                setResults((prev) => prev.map((r) => recalculateStudentResult(r, next)));
              }
            }}
            onNext={() => setStep(2)}
          />
        )}

        {step === 2 && (
          <StepScanUpload
            config={config}
            calibration={calibration}
            onCalibrationChange={setCalibration}
            canvases={canvases}
            fileName={fileName}
            onCanvasesLoaded={(loaded, name) => {
              setCanvases(loaded);
              setFileName(name);
            }}
            onBack={() => setStep(1)}
            onComplete={(graded) => {
              setResults(graded);
              setStep(3);
            }}
          />
        )}

        {step === 3 && (
          <StepResults
            config={config}
            results={results}
            onUpdateStudentName={handleUpdateStudentName}
            onOverrideAnswer={handleOverrideAnswer}
            onBack={() => setStep(2)}
            onResetAll={handleResetAll}
          />
        )}
      </main>

      {/* Enterprise Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
          <span className="font-medium text-slate-600">
            MTs Tahfidz Al Lathifiyah — Sistem Koreksi LJK
          </span>
          <span>
            &copy; 2026{" "}
            <a
              href="https://sandronn.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4 transition hover:text-blue-600 hover:decoration-blue-600"
            >
              Bagas Sandrianto Siregar
            </a>
          </span>
        </div>
      </footer>

      {/* Guide Modal */}
      <GuideModal open={showGuide} onClose={handleCloseGuide} />
    </div>
  );
}
