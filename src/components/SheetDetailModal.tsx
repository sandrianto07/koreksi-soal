"use client";

import React from "react";
import { X } from "lucide-react";
import { AnswerOption, ExamConfig, StudentResult } from "@/types/ljk";
import { OPTIONS_ALL } from "@/lib/omr";

interface SheetDetailModalProps {
  student: StudentResult;
  config: ExamConfig;
  onOverrideAnswer: (
    pageIndex: number,
    questionNumber: number,
    override: AnswerOption | "KOSONG" | undefined
  ) => void;
  onClose: () => void;
}

export default function SheetDetailModal({
  student,
  config,
  onOverrideAnswer,
  onClose,
}: SheetDetailModalProps) {
  const options = OPTIONS_ALL.slice(0, config.optionCount);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4">
      <div className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3.5 sm:items-center sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 sm:text-base">
              Detail Lembar Siswa — Halaman {student.pageIndex + 1}
              {student.studentName ? ` (${student.studentName})` : ""}
            </h3>
            <p className="mt-0.5 text-xs tabular-nums text-slate-500">
              Benar: <strong className="text-emerald-600">{student.correctCount}</strong> | Salah:{" "}
              <strong className="text-rose-600">{student.wrongCount}</strong> | Kosong:{" "}
              <strong>{student.blankCount}</strong> | Ganda:{" "}
              <strong className="text-amber-600">{student.doubleCount}</strong> | Nilai:{" "}
              <strong className="text-slate-900">{student.score.toFixed(1)}</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail"
            className="shrink-0 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 sm:gap-6 sm:p-6 lg:grid-cols-12">
          {/* Left: Scanned Sheet Image */}
          <div className="lg:col-span-6">
            <div className="sticky top-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={student.pageImageDataUrl}
                alt={`Lembar halaman ${student.pageIndex + 1}`}
                className="h-auto w-full object-contain"
              />
            </div>
          </div>

          {/* Right: Question-by-question manual override */}
          <div className="lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Klik huruf opsi untuk mengoreksi manual jawaban siswa (misal jika ada coretan).
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {student.questions.map((q) => {
                const key = config.answerKey[q.questionNumber - 1] || "-";
                const effective = q.manualOverride ?? q.detected;
                const badgeColor =
                  q.status === "correct"
                    ? "border-emerald-200 bg-emerald-50/70"
                    : q.status === "double"
                    ? "border-amber-300 bg-amber-50"
                    : q.status === "blank"
                    ? "border-slate-200 bg-slate-50"
                    : "border-rose-200 bg-rose-50/60";

                return (
                  <div
                    key={q.questionNumber}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 ${badgeColor}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-6 text-xs font-bold text-slate-700">
                        {q.questionNumber}.
                      </span>
                      <div className="text-[11px] text-slate-500">
                        Kunci: <strong className="text-slate-800">{key}</strong>
                        {effective === "GANDA" && (
                          <span className="ml-1.5 rounded bg-amber-200 px-1 py-0.5 text-[10px] font-bold text-amber-900">
                            GANDA
                          </span>
                        )}
                        {effective === "KOSONG" && (
                          <span className="ml-1.5 rounded bg-slate-200 px-1 py-0.5 text-[10px] font-semibold text-slate-700">
                            KOSONG
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      {options.map((opt) => {
                        const active = effective === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              onOverrideAnswer(
                                student.pageIndex,
                                q.questionNumber,
                                q.manualOverride === opt ? undefined : opt
                              )
                            }
                            className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold transition ${
                              active
                                ? q.status === "correct"
                                  ? "bg-emerald-600 text-white"
                                  : "bg-rose-600 text-white"
                                : "border border-slate-300 bg-white text-slate-600 hover:border-blue-500"
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
