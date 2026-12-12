"use client";

import React, { useState } from "react";
import { Check, ClipboardList, FileCheck2, ScanLine } from "lucide-react";
import { AnswerOption, ExamConfig, GridCalibration, StudentResult } from "@/types/ljk";
import { DEFAULT_CALIBRATION, recalculateStudentResult } from "@/lib/omr";
import StepExamSetup from "@/components/StepExamSetup";
import StepScanUpload from "@/components/StepScanUpload";
import StepResults from "@/components/StepResults";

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
    { num: 1, title: "Mapel & Kunci Jawaban", icon: ClipboardList },
    { num: 2, title: "Upload PDF Scan", icon: ScanLine },
    { num: 3, title: "Hasil & Download PDF", icon: FileCheck2 },
  ] as const;

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-900">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo-mts.png"
              alt="Logo MTs Tahfidz Al Lathifiyah"
              className="h-11 w-11 object-contain"
            />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                MTs Tahfidz Al Lathifiyah
              </h1>
              <p className="text-xs font-medium text-slate-500">
                Sistem Koreksi Lembar Jawaban Komputer (LJK)
              </p>
            </div>
          </div>

          {/* Stepper */}
          <nav className="flex items-center gap-2">
            {steps.map((s, idx) => {
              const Icon = s.icon;
              const isDone = step > s.num;
              const isCurrent = step === s.num;
              return (
                <React.Fragment key={s.num}>
                  <button
                    type="button"
                    disabled={s.num > step && results.length === 0 && (s.num === 3 || canvases.length === 0)}
                    onClick={() => {
                      if (s.num <= step) setStep(s.num);
                    }}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      isCurrent
                        ? "bg-blue-600 text-white shadow-sm"
                        : isDone
                        ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {isDone ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{s.title}</span>
                    <span className="sm:hidden">{s.num}</span>
                  </button>
                  {idx < steps.length - 1 && (
                    <div className="h-px w-4 bg-slate-300 hidden sm:block" />
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {step === 1 && (
          <StepExamSetup
            config={config}
            onChange={(next) => {
              setConfig(next);
              // Recalculate existing results if teacher went back and edited keys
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
    </div>
  );
}
