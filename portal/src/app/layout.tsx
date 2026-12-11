import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Outreach hub",
  description: "One shared prospecting workflow: brands, claims, drafts and replies, all in Salesforce.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${sans.variable} min-h-screen bg-slate-50 font-sans text-slate-900 antialiased`}>{children}</body>
    </html>
  );
}
