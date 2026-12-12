"use client";

import React, { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  Lightbulb,
  ScanLine,
  X,
} from "lucide-react";

interface GuideModalProps {
  open: boolean;
  onClose: (dontShowAgain: boolean) => void;
}

export default function GuideModal({ open, onClose }: GuideModalProps) {
  const [dontShowAgain, setDontShowAgain] = useState(false);

  if (!open) return null;

  const steps = [
    {
      num: "01",
      icon: ClipboardList,
      title: "Input Mapel & Kunci Jawaban",
      desc: "Isi Mata Pelajaran, Kelas, Jumlah Soal (1–40), dan rentang Opsi (A–C / A–D / A–E). Masukkan kunci jawaban dengan klik tombol huruf per nomor atau gunakan fitur Tempel Teks Kunci.",
    },
    {
      num: "02",
      icon: ScanLine,
      title: "Upload File PDF & Cek Pratinjau",
      desc: "Unggah 1 file PDF berisi seluruh lembar jawaban siswa dalam satu kelas. Sistem otomatis meluruskan kemiringan kertas dan mengunci posisi bulatan di setiap halaman.",
    },
    {
      num: "03",
      icon: FileCheck2,
      title: "Periksa Hasil & Download PDF",
      desc: "Tinjau rekap nilai beserta potongan gambar nama siswa. Klik Periksa jika ada jawaban Ganda atau coretan untuk koreksi manual, lalu klik Download PDF Hasil.",
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 sm:p-4">
      <div className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Crisp Enterprise Dark Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-3.5 text-white sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-100 ring-1 ring-slate-700">
              <BookOpen className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold tracking-tight sm:text-base">
                Panduan Penggunaan Sistem Koreksi LJK
              </h2>
              <p className="text-xs text-slate-400">MTs Tahfidz Al Lathifiyah</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            aria-label="Tutup panduan"
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto p-4 sm:p-6">
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {steps.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.num} className="flex items-start gap-3.5 p-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-slate-400">
                        {s.num}
                      </span>
                      <h3 className="text-sm font-semibold text-slate-900">{s.title}</h3>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{s.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
              <Lightbulb className="h-4 w-4 text-amber-600" />
              Tips Akurasi Maksimal
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-amber-900/90">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>
                  Pastikan kotak jawaban <strong>1–40</strong> dan garis pembatas tabel tidak
                  terpotong saat proses scan.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>
                  Gunakan tombol <strong>Prev / Next</strong> di pratinjau untuk memastikan halaman
                  lain terbaca tepat, dan atur <strong>Sensitivitas Hitam</strong> bila perlu.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>
                  PDF hasil ekspor sudah mencakup <strong>Rekap Nilai</strong>,{" "}
                  <strong>Detail Jawaban Per Siswa</strong> (beserta daftar nomor ganda), dan{" "}
                  <strong>Analisis Butir Soal</strong>.
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={(e) => setDontShowAgain(e.target.checked)}
              className="h-4 w-4 shrink-0 rounded accent-slate-900"
            />
            Jangan tampilkan panduan ini secara otomatis lagi
          </label>

          <button
            type="button"
            onClick={() => onClose(dontShowAgain)}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 sm:w-auto sm:py-2"
          >
            Mulai Koreksi
          </button>
        </div>
      </div>
    </div>
  );
}
