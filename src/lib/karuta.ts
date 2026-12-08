// Karuta command text the app builds for you to paste into Discord. Nothing here talks to Discord.
// Sources (2026-12-03): karuta.wiki.gg (Cards, Items pages) and an older fan guide. Items marked
// UNVERIFIED were not found in a source; check them in Discord and fix them here if they differ
// (listed in Vault/00 Home/Open Questions.md).

export const JOB_SLOTS = ["A", "B", "C", "D", "E"] as const;
export type JobSlot = (typeof JOB_SLOTS)[number];

export const cmd = {
  /** Show your job board. UNVERIFIED alias. */
  jobBoard: "k!jobboard",
  /** Put a card in a job slot. UNVERIFIED (k!jobworker / k!jw). */
  jobWorker: (slot: JobSlot, code: string) => `k!jw ${slot} ${code}`,
  /** Send a slot to a node. From the wiki: `k!jn {job slot} {node}`. */
  jobNode: (slot: JobSlot, node: string) => `k!jn ${slot} ${node}`,
  /** Send every worker to work. From the wiki: `k!w`. */
  work: "k!work",
  /** List the nodes and their tax. UNVERIFIED. */
  nodes: "k!nodes",
  /** A card's effort breakdown. UNVERIFIED (k!workerinfo / k!wi). */
  workerInfo: (code: string) => `k!wi ${code}`,
  /** Open the shops. From the wiki: k!shop (k!itemshop), k!gemshop. */
  itemShop: "k!shop",
  gemShop: "k!gemshop",
  inventory: "k!inv",
  /** Buy an item by its shop name, e.g. `k!buy mint dust`. */
  buy: (item: string) => `k!buy ${item}`,
};
