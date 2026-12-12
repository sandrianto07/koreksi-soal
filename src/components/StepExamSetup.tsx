"use client";

import React, { useState } from "react";
import { ArrowRight, CheckCircle2, ClipboardPaste, Eraser, Sparkles } from "lucide-react";
import { AnswerOption, ExamConfig } from "@/types/ljk";
import { OPTIONS_ALL } from "@/lib/omr";

const QUICK_SUBJECTS = [
  "Bahasa Inggris",
  "Bahasa Indonesia",
  "Matematika",
  "IPA",
  "IPS",
  "Al-Qur'an Hadits",
  "Aqidah Akhlaq",
  "Fiqih",
  "SKI",
  "Bahasa Arab",
  "PKN",
  "PJOK",
  "Bahasa Jawa",
  "Informatika",
];

interface StepExamSetupProps {
  config: ExamConfig;
  onChange: (next: ExamConfig) => void;
  onNext: () => void;
}

export default function StepExamSetup({ config, onChange, onNext }: StepExamSetupProps) {
  const [pasteInput, setPasteInput] = useState("");
  const [showPasteBox, setShowPasteBox] = useState(false);

  const options = OPTIONS_ALL.slice(0, config.optionCount);
  const filledKeyCount = config.answerKey
    .slice(0, config.questionCount)
    .filter((k) => k !== "").length;

  const handleQuestionCountChange = (count: number) => {
    const clamped = Math.max(1, Math.min(50, count || 1));
    const nextKey = [...config.answerKey];
    while (nextKey.length < clamped) nextKey.push("");
    onChange({ ...config, questionCount: clamped, answerKey: nextKey });
  };

  const handleOptionCountChange = (optCount: 3 | 4 | 5) => {
    const allowed = OPTIONS_ALL.slice(0, optCount);
    const cleanedKey = config.answerKey.map((k) =>
      k && allowed.includes(k as AnswerOption) ? k : ""
    );
    onChange({ ...config, optionCount: optCount, answerKey: cleanedKey });
  };

  const handleSetKey = (index: number, opt: AnswerOption) => {
    const nextKey = [...config.answerKey];
    nextKey[index] = nextKey[index] === opt ? "" : opt;
    onChange({ ...config, answerKey: nextKey });
  };

  const handleApplyPaste = () => {
    const allowed = new Set<string>(options);
    const chars = pasteInput
      .toUpperCase()
      .replace(/[^A-E]/g, "")
      .split("")
      .filter((c) => allowed.has(c));

    if (chars.length === 0) return;

    const nextKey = [...config.answerKey];
    for (let i = 0; i < config.questionCount && i < chars.length; i++) {
      nextKey[i] = chars[i] as AnswerOption;
    }
    onChange({ ...config, answerKey: nextKey });
    setPasteInput("");
    setShowPasteBox(false);
  };

  const handleFillDemoKey = () => {
    const nextKey: (AnswerOption | "")[] = [];
    for (let i = 0; i < config.questionCount; i++) {
      nextKey.push(options[i % options.length]);
    }
    onChange({
      ...config,
      subject: config.subject || "Bahasa Inggris",
      className: config.className || "8",
      answerKey: nextKey,
    });
  };

  const handleClearKeys = () => {
    onChange({
      ...config,
      answerKey: Array(config.questionCount).fill(""),
    });
  };

  const canProceed =
    config.subject.trim().length > 0 &&
    config.questionCount > 0 &&
    filledKeyCount === config.questionCount;

  return (
    <div className="space-y-6">
      {/* Exam Metadata Card */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 bg-slate-50/70 px-6 py-4">
          <h2 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
            01. Identitas Ujian &amp; Pengaturan Soal
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Isi mata pelajaran, kelas, jumlah soal, dan rentang pilihan jawaban sesuai LJK.
          </p>
        </div>

        <div className="p-6">

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="block text-sm font-medium text-slate-700">
              Mata Pelajaran <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={config.subject}
              onChange={(e) => onChange({ ...config, subject: e.target.value })}
              placeholder="Contoh: Bahasa Inggris"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Kelas</label>
            <input
              type="text"
              value={config.className}
              onChange={(e) => onChange({ ...config, className: e.target.value })}
              placeholder="Contoh: 8A / 8"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Tanggal Ujian</label>
            <input
              type="date"
              value={config.examDate}
              onChange={(e) => onChange({ ...config, examDate: e.target.value })}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Jumlah Soal (1–40)
            </label>
            <input
              type="number"
              min={1}
              max={40}
              value={config.questionCount}
              onChange={(e) => handleQuestionCountChange(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Opsi Jawaban</label>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {([3, 4, 5] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => handleOptionCountChange(cnt)}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                    config.optionCount === cnt
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  A – {String.fromCharCode(64 + cnt)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700">Skala Nilai</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={config.maxScore}
                onChange={(e) =>
                  onChange({ ...config, maxScore: Math.max(1, Number(e.target.value) || 100) })
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">KKM</label>
              <input
                type="number"
                min={0}
                max={config.maxScore}
                value={config.passingGrade}
                onChange={(e) =>
                  onChange({ ...config, passingGrade: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>
        </div>

        {/* Quick subject chips */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-400">Pilih cepat mapel:</span>
          {QUICK_SUBJECTS.map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => onChange({ ...config, subject: subj })}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                config.subject === subj
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {subj}
            </button>
          ))}
        </div>
        </div>
      </section>

      {/* Answer Key Grid Card */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
          <div>
            <h2 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
              02. Input Kunci Jawaban
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Terisi:{" "}
              <span
                className={`font-semibold tabular-nums ${
                  filledKeyCount === config.questionCount ? "text-emerald-600" : "text-amber-600"
                }`}
              >
                {filledKeyCount} / {config.questionCount} soal
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              Tempel Teks Kunci
            </button>
            <button
              type="button"
              onClick={handleFillDemoKey}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Isi Contoh
            </button>
            <button
              type="button"
              onClick={handleClearKeys}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
            >
              <Eraser className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        <div className="p-6 pt-0">
          {showPasteBox && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <label className="block text-xs font-medium text-blue-900">
              Tempel urutan huruf kunci jawaban (contoh: ABCDABCD... atau 1.A 2.B 3.C)
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder="Contoh: ABCDABCDABCD..."
                className="flex-1 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600"
              />
              <button
                type="button"
                onClick={handleApplyPaste}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Terapkan
              </button>
            </div>
          </div>
        )}

        {/* 4-column layout mirroring the LJK sheet */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: Math.ceil(config.questionCount / 10) }).map((_, colIdx) => {
            const startQ = colIdx * 10 + 1;
            const endQ = Math.min(config.questionCount, (colIdx + 1) * 10);
            return (
              <div
                key={colIdx}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
              >
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Soal {startQ} – {endQ}
                </div>
                {Array.from({ length: endQ - startQ + 1 }).map((__, offset) => {
                  const qNum = startQ + offset;
                  const current = config.answerKey[qNum - 1] || "";
                  return (
                    <div
                      key={qNum}
                      className={`flex items-center justify-between rounded-lg px-2 py-1 ${
                        offset === 5 ? "mt-3 border-t border-slate-200 pt-2.5" : ""
                      }`}
                    >
                      <span className="w-6 text-xs font-semibold text-slate-600">{qNum}.</span>
                      <div className="flex items-center gap-1.5">
                        {options.map((opt) => {
                          const selected = current === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleSetKey(qNum - 1, opt)}
                              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition ${
                                selected
                                  ? "bg-blue-600 text-white shadow-sm"
                                  : "border border-slate-300 bg-white text-slate-600 hover:border-blue-400 hover:text-blue-600"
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
            );
          })}
        </div>
        </div>
      </section>

      {/* Next Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex items-center gap-2 text-xs text-slate-600 sm:text-sm">
          {canProceed ? (
            <>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>Kunci jawaban lengkap. Siap mengunggah file PDF.</span>
            </>
          ) : (
            <span>
              Lengkapi <strong className="text-slate-900">Mata Pelajaran</strong> dan seluruh{" "}
              <strong className="text-slate-900">Kunci Jawaban ({config.questionCount} soal)</strong>{" "}
              untuk melanjutkan.
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={!canProceed}
          onClick={onNext}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 sm:w-auto sm:text-sm"
        >
          Lanjut Upload PDF
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
