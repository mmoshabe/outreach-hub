import type { Metadata } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const sans = Inter({ variable: "--font-inter", subsets: ["latin"] });
const serif = Source_Serif_4({ variable: "--font-serif4", subsets: ["latin"], style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Outreach hub",
  description: "Sponsorship outreach for a sports partnerships agency: clients, brands, drafts and replies, all in Salesforce.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body className="min-h-screen bg-white font-sans text-ash-900 antialiased">{children}</body>
    </html>
  );
}
