import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import CompanyAccessGate from "@/components/access/CompanyAccessGate";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://painel.m1mconnect.com.br"),
  title: "Admin M1M Connect",
  description: "Conecte. Atenda. Cres\u00e7a.",
  openGraph: {
    title: "Admin M1M Connect",
    description: "Conecte. Atenda. Cres\u00e7a.",
    url: "https://painel.m1mconnect.com.br",
    siteName: "Admin M1M Connect",
    images: [
      {
        url: "/m1m-connect-og.png",
        width: 1200,
        height: 630,
        alt: "Admin M1M Connect",
      },
    ],
    locale: "pt_BR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Admin M1M Connect",
    description: "Conecte. Atenda. Cres\u00e7a.",
    images: ["/m1m-connect-og.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}><CompanyAccessGate>{children}</CompanyAccessGate></Suspense>
      </body>
    </html>
  );
}
