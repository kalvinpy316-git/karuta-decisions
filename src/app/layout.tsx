import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Nav } from "@/components/Nav";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Karuta Decision Dashboard",
  description: "Keep, Use or Burn decisions from your ksheet export",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className={`${geistSans.variable} ${geistMono.variable} min-h-screen bg-zinc-950 text-zinc-200 antialiased`}>
        <header className="border-b border-zinc-800 bg-zinc-950/90">
          <div className="mx-auto flex max-w-7xl items-center gap-6 px-6 py-3">
            <span className="font-semibold text-zinc-100">Karuta Decisions</span>
            <Nav />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-6 py-6">{children}</main>
      </body>
    </html>
  );
}
