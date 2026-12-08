import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { AppShell } from "@/components/AppShell";
import { ArtProvider } from "@/components/art";
import { DetailsProvider } from "@/components/CardDetails";
import { SettingsProvider } from "@/components/useSettings";
import { ProfilesProvider } from "@/components/useProfiles";
import { CollectionProvider } from "@/components/useCollection";
import { TagsProvider } from "@/components/useTags";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const serif = Instrument_Serif({ variable: "--font-instrument-serif", subsets: ["latin"], weight: "400", style: "italic" });

export const metadata: Metadata = {
  title: "Karuta Decisions",
  description: "Keep, Use or Burn decisions from your ksheet export",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className={`${geistSans.variable} ${geistMono.variable} ${serif.variable} min-h-screen font-sans text-slate-200 antialiased`}>
        <SettingsProvider>
          <ProfilesProvider>
            <CollectionProvider>
              <TagsProvider>
                <ArtProvider>
                  <DetailsProvider>
                    <AppShell>{children}</AppShell>
                  </DetailsProvider>
                </ArtProvider>
              </TagsProvider>
            </CollectionProvider>
          </ProfilesProvider>
        </SettingsProvider>
      </body>
    </html>
  );
}
