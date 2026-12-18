import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "LinkPulse — Zero-OAuth YouTube Affiliate & Link Safety Radar",
    template: "%s | LinkPulse",
  },
  description:
    "Find silent affiliate revenue leaks across your old YouTube videos without changing a single link or giving OAuth access.",
  openGraph: {
    type: "website",
    siteName: "LinkPulse",
    title: "LinkPulse — Zero-OAuth YouTube Affiliate & Link Safety Radar",
    description:
      "Find silent affiliate revenue leaks across your old YouTube videos without changing a single link or giving OAuth access.",
    url: appUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "LinkPulse — Zero-OAuth YouTube Affiliate & Link Safety Radar",
    description:
      "Find silent affiliate revenue leaks across your old YouTube videos without changing a single link or giving OAuth access.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
