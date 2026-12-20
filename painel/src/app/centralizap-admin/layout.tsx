import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Centralizap Admin",
};

export default function CentralizapAdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}