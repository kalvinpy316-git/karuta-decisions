import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif, Inter, Nunito, Outfit, Space_Grotesk } from "next/font/google";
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
// Optional interface fonts (Settings → Look); only the chosen one is used, the rest load lazily.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], preload: false });
const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"], preload: false });
const nunito = Nunito({ variable: "--font-nunito", subsets: ["latin"], preload: false });
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"], preload: false });

// Applies the saved palette and font before the first paint, so the page doesn't flash the default look.
const LOOK_SCRIPT = `try{var l=JSON.parse(localStorage.getItem("karutaLook")||"{}");if(l.theme)document.documentElement.dataset.theme=l.theme;if(l.font)document.documentElement.dataset.font=l.font;}catch(e){}`;

export const metadata: Metadata = {
  title: "Karuta Decisions",
  description: "Keep, Use or Burn decisions from your ksheet export",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} ${serif.variable} ${inter.variable} ${grotesk.variable} ${nunito.variable} ${outfit.variable} min-h-screen font-sans text-slate-200 antialiased`}>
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
