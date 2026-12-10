import type { Metadata } from "next";
import { Barlow_Condensed, Fredoka, Geist, Geist_Mono, Instrument_Serif, Patrick_Hand, Pixelify_Sans, Playfair_Display, Space_Grotesk } from "next/font/google";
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
const grotesk = Space_Grotesk({ variable: "--font-grotesk", subsets: ["latin"], preload: false });
const fredoka = Fredoka({ variable: "--font-fredoka", subsets: ["latin"], preload: false });
const condensed = Barlow_Condensed({ variable: "--font-condensed", subsets: ["latin"], weight: ["400", "500", "600", "700"], preload: false });
const hand = Patrick_Hand({ variable: "--font-hand", subsets: ["latin"], weight: "400", preload: false });
const pixel = Pixelify_Sans({ variable: "--font-pixel", subsets: ["latin"], preload: false });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], preload: false });
const FONT_VARS = [geistSans, geistMono, serif, grotesk, fredoka, condensed, hand, pixel, playfair].map((f) => f.variable).join(" ");

// Applies the saved palette and font before the first paint, so the page doesn't flash the default look.
const LOOK_SCRIPT = `try{var l=JSON.parse(localStorage.getItem("karutaLook")||"{}"),h=document.documentElement;for(var k in l.data||{})h.dataset[k]=l.data[k];for(var v in l.vars||{})h.style.setProperty(v,l.vars[v]);}catch(e){}`;

export const metadata: Metadata = {
  title: "Karuta Decisions",
  description: "Keep, Use or Burn decisions from your ksheet export",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The font variables sit on <html>: html[data-font] picks one of them, and a variable has to exist where it's used.
    <html lang="en" className={`dark ${FONT_VARS}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOOK_SCRIPT }} />
      </head>
      <body className={`min-h-screen font-sans text-slate-200 antialiased`}>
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
