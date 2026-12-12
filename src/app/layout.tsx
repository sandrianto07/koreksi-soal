import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Sistem Koreksi LJK — MTs Tahfidz Al Lathifiyah",
    template: "%s | MTs Tahfidz Al Lathifiyah",
  },
  description:
    "Sistem Koreksi Lembar Jawaban Komputer (LJK) otomatis berbasis web untuk MTs Tahfidz Al Lathifiyah. Mendukung unggah PDF hasil scan, deteksi OMR otomatis, koreksi manual, dan ekspor laporan PDF lengkap.",
  keywords: [
    "Koreksi LJK",
    "LJK Online",
    "OMR Scanner PDF",
    "MTs Tahfidz Al Lathifiyah",
    "Koreksi Soal Otomatis",
    "Lembar Jawaban Komputer",
    "Analisis Butir Soal",
  ],
  authors: [{ name: "Bagas Sandrianto Siregar", url: "https://sandronn.vercel.app" }],
  creator: "Bagas Sandrianto Siregar",
  publisher: "MTs Tahfidz Al Lathifiyah",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  icons: {
    icon: "/images/logo-mts.png",
    apple: "/images/logo-mts.png",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "MTs Tahfidz Al Lathifiyah — Koreksi LJK",
    title: "Sistem Koreksi LJK — MTs Tahfidz Al Lathifiyah",
    description:
      "Aplikasi koreksi Lembar Jawaban Komputer (LJK) otomatis dari PDF hasil scan lengkap dengan rekap nilai, detail jawaban per siswa, dan analisis butir soal.",
    images: [
      {
        url: "/images/logo-mts.png",
        width: 512,
        height: 512,
        alt: "Logo MTs Tahfidz Al Lathifiyah",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Sistem Koreksi LJK — MTs Tahfidz Al Lathifiyah",
    description:
      "Sistem Koreksi LJK otomatis dari PDF hasil scan dengan laporan nilai dan analisis butir soal.",
    images: ["/images/logo-mts.png"],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Sistem Koreksi LJK — MTs Tahfidz Al Lathifiyah",
  description:
    "Aplikasi web untuk mengoreksi Lembar Jawaban Komputer (LJK) secara otomatis dari file PDF hasil scan, lengkap dengan deteksi OMR per halaman dan ekspor laporan PDF.",
  applicationCategory: "EducationalApplication",
  operatingSystem: "All",
  inLanguage: "id-ID",
  publisher: {
    "@type": "EducationalOrganization",
    name: "MTs Tahfidz Al Lathifiyah",
  },
  author: {
    "@type": "Person",
    name: "Bagas Sandrianto Siregar",
    url: "https://sandronn.vercel.app",
  },
  featureList: [
    "Input mata pelajaran, kelas, jumlah soal (1-40), dan kunci jawaban",
    "Deteksi OMR otomatis per halaman PDF dengan auto-deskew",
    "Koreksi manual untuk jawaban ganda atau coretan",
    "Ekspor laporan PDF berisi rekap nilai, detail jawaban per siswa, dan analisis butir soal",
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
