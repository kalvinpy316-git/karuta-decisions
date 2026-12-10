// Forgiving card search: any word order, ignores punctuation ("re:dive" finds "Re: Dive"),
// word prefixes ("prin conn"), auto acronyms ("hsr"), and known or custom abbreviations ("jjba", "jjk").
import { normalize } from "./art/match";

/** Common fan abbreviations. Key: words that appear in the series name. Value: what people type. */
export const BUILTIN_ALIASES: { match: string; aliases: string[] }[] = [
  { match: "jojo s bizarre adventure", aliases: ["jjba", "jojo"] },
  { match: "jujutsu kaisen", aliases: ["jjk"] },
  { match: "my hero academia", aliases: ["mha", "bnha"] },
  { match: "boku no hero academia", aliases: ["mha", "bnha"] },
  { match: "attack on titan", aliases: ["aot", "snk"] },
  { match: "shingeki no kyojin", aliases: ["aot", "snk"] },
  { match: "demon slayer", aliases: ["kny", "ds"] },
  { match: "kimetsu no yaiba", aliases: ["kny", "ds"] },
  { match: "one piece", aliases: ["op"] },
  { match: "fate grand order", aliases: ["fgo"] },
  { match: "fate stay night", aliases: ["fsn"] },
  { match: "honkai star rail", aliases: ["hsr"] },
  { match: "honkai impact", aliases: ["hi3", "hi3rd"] },
  { match: "genshin impact", aliases: ["gi", "genshin"] },
  { match: "zenless zone zero", aliases: ["zzz"] },
  { match: "one punch man", aliases: ["opm"] },
  { match: "sword art online", aliases: ["sao"] },
  { match: "re zero", aliases: ["rezero", "rz"] },
  { match: "princess connect", aliases: ["pcr", "priconne", "re dive", "redive"] },
  { match: "dragon ball", aliases: ["db", "dbz", "dbs"] },
  { match: "hunter x hunter", aliases: ["hxh"] },
  { match: "chainsaw man", aliases: ["csm"] },
  { match: "bungou stray dogs", aliases: ["bsd"] },
  { match: "bungo stray dogs", aliases: ["bsd"] },
  { match: "the promised neverland", aliases: ["tpn"] },
  { match: "neon genesis evangelion", aliases: ["nge", "eva"] },
  { match: "evangelion", aliases: ["eva"] },
  { match: "spy x family", aliases: ["sxf"] },
  { match: "mushoku tensei", aliases: ["mt", "jobless"] },
  { match: "that time i got reincarnated as a slime", aliases: ["slime", "tensura", "ttigraas"] },
  { match: "the seven deadly sins", aliases: ["sds", "nnt"] },
  { match: "fullmetal alchemist", aliases: ["fma", "fmab"] },
  { match: "date a live", aliases: ["dal"] },
  { match: "danganronpa", aliases: ["dr", "drv3"] },
  { match: "idolm ster", aliases: ["imas", "idolmaster"] },
  { match: "love live", aliases: ["ll"] },
  { match: "blue archive", aliases: ["ba", "bluearch"] },
  { match: "azur lane", aliases: ["al"] },
  { match: "arknights", aliases: ["ak"] },
  { match: "nikke goddess of victory", aliases: ["nikke"] },
  { match: "puella magi madoka magica", aliases: ["pmmm", "madoka"] },
  { match: "touhou", aliases: ["2hu", "th"] },
  { match: "pokemon", aliases: ["poke", "pkmn"] },
  { match: "black clover", aliases: ["bc"] },
  { match: "bleach sennen kessen", aliases: ["tybw"] },
  { match: "kaguya sama", aliases: ["kaguya"] },
  { match: "oshi no ko", aliases: ["onk"] },
  { match: "hell s paradise", aliases: ["jigokuraku"] },
  { match: "solo leveling", aliases: ["sl"] },
  { match: "the quintessential quintuplets", aliases: ["5toubun", "quints"] },
  { match: "rascal does not dream", aliases: ["bunny girl", "aobuta"] },
  { match: "konosuba", aliases: ["kono"] },
  { match: "mo dao zu shi", aliases: ["mdzs"] },
  { match: "jojo", aliases: ["jjba"] },
  { match: "k on", aliases: ["kon"] },
  { match: "don t toy with me miss nagatoro", aliases: ["nagatoro"] },
  { match: "frieren", aliases: ["sousou no frieren"] },
  { match: "steins gate", aliases: ["sg"] },
  { match: "code geass", aliases: ["cg"] },
  { match: "naruto", aliases: ["nrt"] },
  { match: "tokyo ghoul", aliases: ["tg"] },
  { match: "mobile suit gundam", aliases: ["gundam", "msg"] },
  { match: "girls und panzer", aliases: ["garupan", "gup"] },
  { match: "uma musume", aliases: ["umamusume", "uma"] },
];

const STOP = new Set(["the", "a", "of", "no", "to", "wa", "ga", "and", "x"]);

/** Acronyms from a name: "Honkai: Star Rail" → hsr; also with small words dropped. */
function acronyms(words: string[]): string[] {
  const all = words.map((w) => w[0]).join("");
  const content = words.filter((w) => !STOP.has(w) && !/^\d+(st|nd|rd|th)?$/.test(w) && w !== "season").map((w) => w[0]).join("");
  return [all, content].filter((a) => a.length >= 2);
}

export interface Searchable {
  code: string;
  character: string;
  series: string;
  tag?: string;
  alias?: string;
}

export interface SearchIndex {
  words: string[];
  joined: string;
  /** The text with no spaces, so "hells paradise" finds "Hell's Paradise" (the apostrophe splits "hell s"). */
  flat: string;
  short: Set<string>; // acronyms and abbreviations, compared whole
}

export function buildIndex(c: Searchable, custom: { short: string; full: string }[]): SearchIndex {
  const series = normalize(c.series);
  const character = normalize(c.character);
  const text = [character, series, normalize(c.code), normalize(c.tag ?? ""), normalize(c.alias ?? "")].join(" ").trim();
  const words = text.split(" ").filter(Boolean);
  const short = new Set<string>([...acronyms(series.split(" ").filter(Boolean)), ...acronyms(character.split(" ").filter(Boolean))]);
  const compact = (s: string) => normalize(s).replace(/ /g, "");
  for (const b of BUILTIN_ALIASES) if (series.includes(b.match)) b.aliases.forEach((a) => short.add(compact(a)));
  for (const a of custom) {
    const full = normalize(a.full);
    if (full && (series.includes(full) || character.includes(full))) short.add(compact(a.short));
  }
  return { words, joined: words.join(" "), flat: words.join(""), short };
}

/** Every query word must match something, in any order: a word prefix, part of the text, or an abbreviation. */
export function matches(index: SearchIndex, query: string): boolean {
  const q = normalize(query);
  if (!q) return true;
  const compactQ = q.replace(/ /g, "");
  if (index.short.has(compactQ)) return true; // "jjba", "re dive", "bunny girl"
  if (compactQ.length >= 4 && index.flat.includes(compactQ)) return true; // spacing and punctuation differ: "hells paradise", "rezero"
  return q.split(" ").every(
    (t) => index.short.has(t) || index.words.some((w) => w.startsWith(t)) || (t.length >= 3 && index.joined.includes(t)),
  );
}
