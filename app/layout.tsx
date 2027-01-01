import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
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
    default: "DescRadar — Zero-OAuth YouTube Affiliate & Link Safety Radar",
    template: "%s | DescRadar",
  },
  description:
    "Find silent affiliate revenue leaks across your old YouTube videos without changing a single link or giving OAuth access.",
  openGraph: {
    type: "website",
    siteName: "DescRadar",
    title: "DescRadar — Zero-OAuth YouTube Affiliate & Link Safety Radar",
    description:
      "Find silent affiliate revenue leaks across your old YouTube videos without changing a single link or giving OAuth access.",
    url: appUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "DescRadar — Zero-OAuth YouTube Affiliate & Link Safety Radar",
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
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
