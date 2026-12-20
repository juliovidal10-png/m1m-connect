import type { Metadata } from "next";
import { headers } from "next/headers";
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

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();

  const host = requestHeaders.get("host")?.trim().replace(/:443$/, "").toLowerCase() ?? "";

  const isCentralizap =
    host === "connect.marketing1minuto.com" ||
    host === "www.connect.marketing1minuto.com";

  const title = isCentralizap
    ? "Painel | Centralizap"
    : "M1M Connect Admin";

  const origin = isCentralizap
    ? "https://connect.marketing1minuto.com"
    : "https://painel.m1mconnect.com.br";

  const favicon = isCentralizap
    ? "/brand/centralizap-favicon.png"
    : "/brand/m1m-connect-favicon.png";

  const description = "Conecte. Atenda. Cres\u00e7a.";

  return {
    metadataBase: new URL(origin),
    title,
    description,
    icons: {
      icon: [{ url: favicon, type: "image/png" }],
      apple: [{ url: favicon, type: "image/png" }],
    },
    openGraph: {
      title,
      description,
      url: origin,
      siteName: isCentralizap ? "Centralizap" : "M1M Connect Admin",
      images: [
        isCentralizap
          ? { url: favicon, alt: "Centralizap" }
          : {
              url: "/m1m-connect-og.png",
              width: 1200,
              height: 630,
              alt: "M1M Connect Admin",
            },
      ],
      locale: "pt_BR",
      type: "website",
    },
    twitter: {
      card: isCentralizap ? "summary" : "summary_large_image",
      title,
      description,
      images: [isCentralizap ? favicon : "/m1m-connect-og.png"],
    },
  };
}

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
