"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Download,
  Eye,
  FileCheck2,
  RotateCcw,
  Users,
} from "lucide-react";
import { AnswerOption, ExamConfig, StudentResult } from "@/types/ljk";
import { exportResultsToPdf } from "@/lib/pdf";
import SheetDetailModal from "./SheetDetailModal";

interface StepResultsProps {
  config: ExamConfig;
  results: StudentResult[];
  onUpdateStudentName: (pageIndex: number, name: string) => void;
  onOverrideAnswer: (
    pageIndex: number,
    questionNumber: number,
    override: AnswerOption | "KOSONG" | undefined
  ) => void;
  onBack: () => void;
  onResetAll: () => void;
}

export default function StepResults({
  config,
  results,
  onUpdateStudentName,
  onOverrideAnswer,
  onBack,
  onResetAll,
}: StepResultsProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [includeStudentDetails, setIncludeStudentDetails] = useState(true);
  const [includeItemAnalysis, setIncludeItemAnalysis] = useState(true);

  const scores = results.map((r) => r.score);
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  const maxVal = scores.length ? Math.max(...scores) : 0;
  const minVal = scores.length ? Math.min(...scores) : 0;
  const passedCount = results.filter((r) => r.score >= config.passingGrade).length;

  const selectedStudent =
    selectedIndex !== null ? results.find((r) => r.pageIndex === selectedIndex) ?? null : null;

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
            Hasil Koreksi — {config.subject}
            {config.className ? ` (Kelas ${config.className})` : ""}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            {results.length} lembar siswa telah dikoreksi. Ketik nama opsional atau langsung unduh
            laporan PDF lengkap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={includeStudentDetails}
              onChange={(e) => setIncludeStudentDetails(e.target.checked)}
              className="h-4 w-4 rounded accent-slate-900"
            />
            Detail Jawaban Per Siswa
          </label>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={includeItemAnalysis}
              onChange={(e) => setIncludeItemAnalysis(e.target.checked)}
              className="h-4 w-4 rounded accent-slate-900"
            />
            Analisis Butir Soal
          </label>

          <button
            type="button"
            onClick={() =>
              void exportResultsToPdf(config, results, {
                includeStudentDetails,
                includeItemAnalysis,
              })
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700 sm:w-auto sm:text-sm"
          >
            <Download className="h-4 w-4" />
            Download PDF Hasil
          </button>
        </div>
      </section>

      {/* Summary Stats */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          icon={<Users className="h-5 w-5 text-blue-600" />}
          label="Total Peserta"
          value={`${results.length} siswa`}
          bg="bg-blue-50"
        />
        <StatCard
          icon={<FileCheck2 className="h-5 w-5 text-indigo-600" />}
          label="Rata-rata Nilai"
          value={avg.toFixed(1)}
          bg="bg-indigo-50"
        />
        <StatCard
          icon={<Award className="h-5 w-5 text-amber-600" />}
          label="Tertinggi / Terendah"
          value={`${maxVal.toFixed(1)} / ${minVal.toFixed(1)}`}
          bg="bg-amber-50"
        />
        <StatCard
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
          label={`Tuntas (≥ ${config.passingGrade})`}
          value={`${passedCount} / ${results.length}`}
          bg="bg-emerald-50"
        />
      </section>

      {/* Student Results Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <th className="px-4 py-3 text-center w-14">No</th>
                <th className="px-4 py-3">Potongan Nama (Scan LJK) &amp; Nama Ketik</th>
                <th className="px-3 py-3 text-center">Benar</th>
                <th className="px-3 py-3 text-center">Salah</th>
                <th className="px-3 py-3 text-center">Kosong</th>
                <th className="px-3 py-3 text-center">Ganda</th>
                <th className="px-4 py-3 text-center">Nilai</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.map((r, idx) => {
                const passed = r.score >= config.passingGrade;
                return (
                  <tr key={r.pageIndex} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 text-center font-semibold text-slate-700">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                        {r.nameCropDataUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={r.nameCropDataUrl}
                            alt={`Nama halaman ${r.pageIndex + 1}`}
                            className="h-9 w-auto rounded border border-slate-200 bg-white object-contain"
                          />
                        )}
                        <input
                          type="text"
                          value={r.studentName}
                          onChange={(e) => onUpdateStudentName(r.pageIndex, e.target.value)}
                          placeholder={`Opsional: ketik nama siswa ${idx + 1}`}
                          className="w-full min-w-[180px] max-w-[240px] rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500"
                        />
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center font-semibold text-emerald-700">
                      {r.correctCount}
                    </td>
                    <td className="px-3 py-3 text-center font-medium text-rose-600">
                      {r.wrongCount}
                    </td>
                    <td className="px-3 py-3 text-center text-slate-500">{r.blankCount}</td>
                    <td className="px-3 py-3 text-center">
                      {r.doubleCount > 0 ? (
                        <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                          {r.doubleCount}
                        </span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center text-base font-bold text-slate-900">
                      {r.score.toFixed(1)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          passed
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {passed ? "Tuntas" : "Belum"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedIndex(r.pageIndex)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Periksa
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Kalibrasi Ulang / Ganti PDF
        </button>

        <button
          type="button"
          onClick={onResetAll}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="h-4 w-4" />
          Koreksi Mapel / Kelas Lain
        </button>
      </div>

      {/* Modal Detail */}
      {selectedStudent && (
        <SheetDetailModal
          student={selectedStudent}
          config={config}
          onOverrideAnswer={onOverrideAnswer}
          onClose={() => setSelectedIndex(null)}
        />
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  bg,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  bg: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${bg}`}>
          {icon}
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className="text-lg font-bold tabular-nums text-slate-900">{value}</p>
        </div>
      </div>
    </div>
  );
}
