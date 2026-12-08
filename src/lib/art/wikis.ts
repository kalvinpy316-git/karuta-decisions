// Built-in wiki list: which wiki holds the official art for a series that AniList misses.
// Every entry was checked to exist on 2026-12-03. A wiki is either a Fandom name ("epicseven" →
// epicseven.fandom.com) or the host of another MediaWiki site listed in WIKI_HOSTS.
// Wikis are tried in order until one has a confident match. Your own choice per series
// (Settings → Card art, or Change art → Wiki) always comes first.

/** Non-Fandom MediaWiki sites: host → path of api.php. */
export const WIKI_HOSTS: Record<string, string> = {
  "jojowiki.com": "/api.php",
  "iopwiki.com": "/api.php",
};

/** Bump when SERIES_WIKIS gains entries: missing art from before is looked up again once. */
export const SERIES_WIKIS_VERSION = 2;

/** Matched against the normalized series name ("Pokémon Sun & Moon" → "pokemon sun moon"). */
export const SERIES_WIKIS: [RegExp, string[]][] = [
  // Games
  [/^nikke|goddess of victory nikke/, ["nikke-goddess-of-victory-international"]],
  [/alchemist code/, ["thealchemistcode"]],
  [/^epic seven/, ["epicseven"]],
  [/granblue/, ["granblue"]],
  [/honkai impact/, ["honkaiimpact3"]],
  [/star rail/, ["honkai-star-rail"]],
  [/genshin/, ["genshin-impact"]],
  [/zenless/, ["zenless-zone-zero"]],
  [/wuthering waves/, ["wutheringwaves"]],
  [/food fantasy/, ["food-fantasy"]],
  [/neural cloud|girls frontline/, ["iopwiki.com"]],
  [/punishing gray raven/, ["punishing-gray-raven"]],
  [/blue archive/, ["bluearchive"]],
  [/arknights/, ["arknights"]],
  [/azur lane/, ["blhx"]],
  [/fire emblem/, ["fireemblem"]],
  [/princess connect/, ["princess-connect"]],
  [/kantai collection|kancolle/, ["kancolle"]],
  [/umamusume|uma musume/, ["umamusume"]],
  [/idolm s?ter|idolmaster/, ["idolmaster"]],
  [/love live/, ["love-live"]],
  [/ensemble girls/, ["ensemble-girls"]],
  [/^touhou/, ["touhou"]],
  [/^fate|fate grand order|fate stay night|fate zero/, ["typemoon", "fategrandorder"]],
  // Bulbapedia blocks automated image downloads, so Pokémon uses the Fandom wiki.
  [/^pokemon/, ["pokemon"]],
  [/persona|shin megami|megami tensei/, ["megamitensei"]],
  [/arcane|league of legends/, ["arcane", "leagueoflegends"]],
  [/yu gi oh/, ["yugioh"]],
  // VTubers
  [/hololive/, ["hololive", "virtualyoutuber"]],
  [/nijisanji|vshojo|virtual esports project|vtuber|phase connect/, ["virtualyoutuber"]],
  // Anime and manga that AniList sometimes misses by spelling
  [/one piece/, ["onepiece"]],
  [/naruto|boruto/, ["naruto"]],
  [/jojo/, ["jojowiki.com", "jojo"]],
  [/legend of korra|avatar the last airbender/, ["avatar"]],
  [/evangelion/, ["evangelion"]],
  [/solo leveling/, ["solo-leveling"]],
  [/spy x family/, ["spy-x-family"]],
  [/spy classroom/, ["spy-classroom"]],
  [/girls und panzer/, ["gup"]],
  [/gundam/, ["gundam"]],
  [/^monster$/, ["monster"]],
  [/heaven s design team/, ["heavens-design-team"]],
  [/heavenly delusion/, ["heavenly-delusion"]],
  [/^ultraman/, ["ultra"]],
  [/jujutsu kaisen/, ["jujutsu-kaisen"]],
  [/chainsaw man/, ["chainsaw-man"]],
  [/demon slayer|kimetsu no yaiba/, ["kimetsu-no-yaiba"]],
  [/hunter x hunter/, ["hunterxhunter"]],
  [/^bleach/, ["bleach"]],
  [/dragon ball/, ["dragonball"]],
  [/my hero academia|boku no hero/, ["myheroacademia"]],
  [/attack on titan|shingeki no kyojin/, ["attackontitan"]],
  [/bungo stray dogs|bungou stray dogs/, ["bungostraydogs"]],
  [/tokyo revengers/, ["tokyorevengers"]],
];

/** Built-in wikis for a normalized series name, best first. */
export function builtInWikis(normalizedSeries: string): string[] {
  const out: string[] = [];
  for (const [re, wikis] of SERIES_WIKIS) if (re.test(normalizedSeries)) out.push(...wikis);
  return [...new Set(out)];
}

/** "jojowiki.com" stays a host; anything else is a Fandom name. */
export const isHostWiki = (wiki: string) => wiki.includes(".");

/** What to show for a wiki: "epicseven.fandom.com" or "jojowiki.com". */
export const wikiLabel = (wiki: string) => (isHostWiki(wiki) ? wiki : `${wiki}.fandom.com`);

/** https://…/api.php for a wiki. */
export function wikiApi(wiki: string): string {
  if (!isHostWiki(wiki)) return `https://${wiki}.fandom.com/api.php`;
  return `https://${wiki}${WIKI_HOSTS[wiki] ?? "/api.php"}`;
}
