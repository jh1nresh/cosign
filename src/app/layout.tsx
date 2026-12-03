import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cosine — Open-Source Interactive Proposals, E-Signatures & Deposits",
  description:
    "The open-source Qwilr & PandaDoc alternative. Ship architectural web proposals with selectable scope add-ons, tamper-evident SHA-256 e-signatures, and instant Stripe deposit checkout.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FAF9F6] text-[#141413] selection:bg-[#14532D]/15 selection:text-[#14532D]">
        {children}
      </body>
    </html>
  );
}
