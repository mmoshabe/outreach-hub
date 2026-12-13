import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const sans = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Outreach hub",
  description: "Sponsorship outreach for a sports partnerships agency: clients, brands, drafts and replies, all in Salesforce.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={sans.variable}>
      <body className="min-h-screen bg-ash-100 font-sans text-ash-900 antialiased">{children}</body>
    </html>
  );
}
