import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cosign — Interactive Web Proposals, E-Signatures & Stripe Deposits",
  description: "Interactive web proposals with selectable scope, tamper-evident SHA-256 e-signatures, and Stripe deposits for design studios and agencies.",
  icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }], shortcut: "/favicon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#161513",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Newsreader:opsz,wght@6..72,400;6..72,500&display=swap"
        />
      </head>
      <body className="min-h-[100dvh] bg-[#161513] font-sans text-[#EFE9DE] antialiased selection:bg-[#C9A66B]/25 selection:text-[#EFE9DE]">
        {children}
      </body>
    </html>
  );
}
