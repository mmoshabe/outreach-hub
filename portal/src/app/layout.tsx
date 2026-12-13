import type { Metadata } from "next";
import { Barlow_Condensed, Instrument_Sans } from "next/font/google";
import "./globals.css";

const sans = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });
const score = Barlow_Condensed({ variable: "--font-barlow", subsets: ["latin"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: "Outreach hub",
  description: "Sponsorship outreach for a sports partnerships agency: clients, brands, drafts and replies, all in Salesforce.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${score.variable}`}>
      <body className="min-h-screen bg-ash-50 font-sans text-ash-900 antialiased">{children}</body>
    </html>
  );
}
