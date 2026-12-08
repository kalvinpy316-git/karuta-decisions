// Karuta shop items and the maths behind the Shop tab. Shared by server and browser.
// Prices are what Karuta showed or the wiki says; edit them in the app (Shop → Edit prices) if they change.

export const CURRENCIES = ["gold", "gem", "ticket", "glass", "dust0", "dust1", "dust2", "dust3", "dust4"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Dust tier = the quality of the card burned (0 damaged … 4 mint). */
export const DUST_TIERS: Currency[] = ["dust0", "dust1", "dust2", "dust3", "dust4"];
export const STARS = ["☆☆☆☆", "★☆☆☆", "★★☆☆", "★★★☆", "★★★★"];

export const CURRENCY_LABEL: Record<Currency, string> = {
  gold: "Gold",
  gem: "Gems",
  ticket: "Tickets",
  glass: "Glass",
  dust0: `Dust (${STARS[0]})`,
  dust1: `Dust (${STARS[1]})`,
  dust2: `Dust (${STARS[2]})`,
  dust3: `Dust (${STARS[3]})`,
  dust4: `Dust (${STARS[4]})`,
};

/** Icon per currency (names from src/components/icons.tsx). */
export const CURRENCY_ICON: Record<Currency, "coin" | "gem" | "ticket" | "glass" | "dust"> = {
  gold: "coin",
  gem: "gem",
  ticket: "ticket",
  glass: "glass",
  dust0: "dust",
  dust1: "dust",
  dust2: "dust",
  dust3: "dust",
  dust4: "dust",
};

/** Icon per shop item. */
export type ItemIcon = "license" | "album" | "page" | "worker" | "dust" | "bottle" | "items";

export type Cost = { currency: Currency; amount: number };

export interface ShopItem {
  id: string;
  name: string;
  /** What goes after k!buy, e.g. "mint dust". */
  buy: string;
  shop: "item" | "gem" | "ticket";
  cost: Cost[];
  /** A currency this item turns into (dust you buy adds to your dust). */
  gives?: Currency;
  note: string;
  /** Where the price came from. */
  source: string;
  icon?: ItemIcon;
}

/** Item shop (k!shop) as seen on 2026-12-03. */
export const DEFAULT_ITEMS: ShopItem[] = [
  {
    id: "trade-license",
    name: "Trade License",
    buy: "trade license",
    shop: "item",
    cost: [{ currency: "gold", amount: 1000 }],
    note: "Lets you trade certain items with other players. Lasts forever.",
    source: "k!shop, 2026-12-03",
    icon: "license",
  },
  {
    id: "empty-album",
    name: "Empty Album",
    buy: "empty album",
    shop: "item",
    cost: [{ currency: "gold", amount: 2500 }],
    note: "Lets you create an album.",
    source: "k!shop, 2026-12-03",
    icon: "album",
  },
  {
    id: "empty-page",
    name: "Empty Page",
    buy: "empty page",
    shop: "item",
    cost: [{ currency: "gold", amount: 1000 }],
    note: "Adds a page to an album.",
    source: "k!shop, 2026-12-03",
    icon: "page",
  },
  {
    id: "work-permit",
    name: "Work Permit",
    buy: "work permit",
    shop: "item",
    cost: [{ currency: "gold", amount: 2000 }],
    note: "Lets you have workers with jobs. Lasts 30 days.",
    source: "k!shop, 2026-12-03",
    icon: "worker",
  },
  {
    id: "damaged-dust",
    name: `Dust (${STARS[0]})`,
    buy: "damaged dust",
    shop: "item",
    cost: [
      { currency: "dust2", amount: 4 },
      { currency: "dust1", amount: 2 },
    ],
    gives: "dust0",
    note: "The dust of a damaged card.",
    source: "k!shop, 2026-12-03",
    icon: "dust",
  },
  {
    id: "mint-dust",
    name: `Dust (${STARS[4]})`,
    buy: "mint dust",
    shop: "item",
    cost: [
      { currency: "dust2", amount: 4 },
      { currency: "dust3", amount: 2 },
    ],
    gives: "dust4",
    note: "The dust of a mint condition card.",
    source: "k!shop, 2026-12-03",
    icon: "dust",
  },
  {
    id: "bottle",
    name: "Bottle",
    buy: "bottle",
    shop: "item",
    cost: [{ currency: "glass", amount: 3 }],
    note: "An empty dye bottle. Use it to discover the color!",
    source: "k!shop, 2026-12-03",
    icon: "bottle",
  },
];

export type Wallet = Partial<Record<Currency, number>>;

/** Your items over the defaults (same id replaces), defaults you deleted left out. */
export function mergeItems(stored: { items: ShopItem[]; deleted: string[] } | null): ShopItem[] {
  const own = stored?.items ?? [];
  const deleted = new Set(stored?.deleted ?? []);
  const ids = new Set(own.map((i) => i.id));
  return [...DEFAULT_ITEMS.filter((d) => !ids.has(d.id) && !deleted.has(d.id)), ...own];
}

/** How many you can buy with what you have. Infinity for free items. */
export function maxAffordable(item: ShopItem, wallet: Wallet): number {
  if (!item.cost.length) return Infinity;
  return Math.min(...item.cost.map((c) => (c.amount > 0 ? Math.floor((wallet[c.currency] ?? 0) / c.amount) : Infinity)));
}

/** Total cost of a basket, per currency. */
export function basketCost(items: ShopItem[], qty: Record<string, number>): Wallet {
  const out: Wallet = {};
  for (const it of items) {
    const n = qty[it.id] ?? 0;
    if (!n) continue;
    for (const c of it.cost) out[c.currency] = (out[c.currency] ?? 0) + c.amount * n;
  }
  return out;
}

/** What is left (negative = short) after paying. */
export function afterPaying(wallet: Wallet, cost: Wallet): Wallet {
  const out: Wallet = {};
  for (const k of CURRENCIES) if ((wallet[k] ?? 0) || (cost[k] ?? 0)) out[k] = (wallet[k] ?? 0) - (cost[k] ?? 0);
  return out;
}

export const addWallets = (a: Wallet, b: Wallet): Wallet => {
  const out: Wallet = { ...a };
  for (const k of CURRENCIES) if (b[k]) out[k] = (out[k] ?? 0) + (b[k] ?? 0);
  return out;
};

/** Gold and dust you would get from burning these cards (1 dust of the card's quality each). */
export function burnYield(cards: { quality: number; burnValue: number }[]): Wallet {
  const out: Wallet = {};
  for (const c of cards) {
    const tier = DUST_TIERS[Math.max(0, Math.min(4, c.quality))];
    out[tier] = (out[tier] ?? 0) + 1;
    out.gold = (out.gold ?? 0) + c.burnValue;
  }
  return out;
}

/** k!buy lines for a basket: one line per purchase (Karuta's quantity syntax is unconfirmed), capped. */
export function buyLines(items: ShopItem[], qty: Record<string, number>, cap = 50): string[] {
  const lines: string[] = [];
  for (const it of items) for (let i = 0; i < (qty[it.id] ?? 0) && lines.length < cap; i++) lines.push(`k!buy ${it.buy}`);
  return lines;
}

// ── k!inventory paste ───────────────────────────────────────────────────────

const DUST_WORDS: Record<string, Currency> = { damaged: "dust0", poor: "dust1", good: "dust2", excellent: "dust3", mint: "dust4" };

/** Item name from k!inventory → wallet currency, or null for items the wallet doesn't track. */
function currencyOf(id: string, label: string): Currency | null {
  const s = id.trim().toLowerCase();
  if (/^gold$/.test(s)) return "gold";
  if (/^gems?$/.test(s)) return "gem";
  if (/^tickets?$/.test(s)) return "ticket";
  if (/^glass$/.test(s)) return "glass";
  const dust = s.match(/^(damaged|poor|good|excellent|mint)\s+dust$/);
  if (dust) return DUST_WORDS[dust[1]];
  // "Dust (★★☆☆)": count the filled stars.
  const stars = label.match(/dust\s*\(([★☆]{4})\)/i);
  if (stars) return DUST_TIERS[[...stars[1]].filter((c) => c === "★").length];
  return null;
}

export interface InventoryParse {
  /** Amounts found for the currencies the wallet tracks. */
  found: Wallet;
  /** Other items in the paste (bottles, bandages, frames…). */
  other: { name: string; qty: number }[];
  /** True when the paste says it shows every item (e.g. "Showing items 1–7 of 7"), so missing currencies are 0. */
  complete: boolean;
  lines: number;
}

/**
 * Reads the text of a k!inventory message, e.g.
 *   💰 4,971 · gold · Gold
 *   ✨ 184 · good dust · Dust (★★☆☆)
 *   Showing items 1–7 of 7
 */
export function parseInventory(text: string): InventoryParse {
  const found: Wallet = {};
  const other: InventoryParse["other"] = [];
  let lines = 0;
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(/([\d][\d,.\s]*)\s*·\s*([^·]+?)\s*·\s*(.+)$/);
    if (!m) continue;
    const qty = Number(m[1].replace(/[^\d]/g, ""));
    if (!Number.isFinite(qty)) continue;
    lines++;
    const cur = currencyOf(m[2], m[3]);
    if (cur) found[cur] = (found[cur] ?? 0) + qty;
    else other.push({ name: m[3].trim() || m[2].trim(), qty });
  }
  const show = text.match(/showing items\s+\d+\s*[–—-]\s*(\d+)\s+of\s+(\d+)/i);
  const complete = !!show && Number(show[1]) >= Number(show[2]);
  return { found, other, complete, lines };
}

/** The wallet after a paste: found amounts replace yours; on a complete paste, currencies not listed become 0. */
export function applyInventory(wallet: Wallet, p: InventoryParse): Wallet {
  const out: Wallet = p.complete ? {} : { ...wallet };
  for (const k of CURRENCIES) if (p.found[k] !== undefined) out[k] = p.found[k];
  return out;
}
