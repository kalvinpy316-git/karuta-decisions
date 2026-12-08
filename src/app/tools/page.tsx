"use client";
import { useMemo, useState } from "react";
import { useCollection } from "@/components/useCollection";
import { useStored } from "@/components/useStored";
import { CmdChip } from "@/components/JobBoard";
import { CopyButton, PageHeader, Switch, fmt } from "@/components/ui";
import { Icon, type IconName } from "@/components/icons";
import { cmd } from "@/lib/karuta";
import { CurrencyIcon, Panel } from "@/components/ToolsUi";
import { sfx } from "@/lib/sfx";
import {
  CURRENCIES,
  CURRENCY_LABEL,
  DEFAULT_ITEMS,
  addWallets,
  afterPaying,
  basketCost,
  burnYield,
  buyLines,
  maxAffordable,
  mergeItems,
  applyInventory,
  parseInventory,
  DUST_TIERS,
  STARS,
  type Cost,
  type Currency,
  type ShopItem,
  type Wallet,
} from "@/lib/shop";

type StoredItems = { items: ShopItem[]; deleted: string[] };

export default function ShopPage() {
  const { data } = useCollection();
  const { value: wallet, update: setWallet } = useStored<Wallet>("wallet", {});
  const { value: stored, update: setStored } = useStored<StoredItems | null>("shopItems", null);
  const items = useMemo(() => mergeItems(stored), [stored]);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [withBurns, setWithBurns] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  // Cards marked Burn (protected ones are never burned) and what burning them gives.
  const burnPile = useMemo(() => (data?.cards ?? []).filter((c) => c.decision?.choice === "burn" && !c.protected), [data]);
  const burns = useMemo(() => burnYield(burnPile), [burnPile]);
  const have = withBurns ? addWallets(wallet, burns) : wallet;

  const cost = basketCost(items, qty);
  const left = afterPaying(have, cost);
  const short = CURRENCIES.filter((c) => (left[c] ?? 0) < 0);
  const lines = buyLines(items, qty);

  const saveItem = (it: ShopItem) => {
    setStored((s) => ({ items: [...(s?.items ?? []).filter((x) => x.id !== it.id), it], deleted: (s?.deleted ?? []).filter((d) => d !== it.id) }));
    setEditing(null);
    sfx.success();
  };
  const deleteItem = (id: string) => {
    setStored((s) => ({
      items: (s?.items ?? []).filter((x) => x.id !== id),
      deleted: DEFAULT_ITEMS.some((d) => d.id === id) ? [...new Set([...(s?.deleted ?? []), id])] : (s?.deleted ?? []),
    }));
    setQty((q) => ({ ...q, [id]: 0 }));
    setEditing(null);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Tools · shop"
        title="Karuta"
        accent="shop"
        subtitle="Prices, what you can afford, and ready-to-paste k!buy lines. Nothing here talks to Discord."
        right={
          <div className="flex flex-wrap gap-2">
            <CmdChip text={cmd.itemShop} title="Open the item shop" />
            <CmdChip text={cmd.gemShop} title="Open the gem shop" />
            <CmdChip text={cmd.inventory} title="See what you have" />
          </div>
        }
      />

      <Panel n="01" icon="wallet" title="What you have" subtitle={<>Paste your <span className="font-mono">k!inventory</span> message, or type your balances. Saved per profile.</>}>
        <InventoryPaste wallet={wallet} onApply={setWallet} />
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 xl:grid-cols-9">
          {CURRENCIES.map((c) => (
            <label key={c} className="block">
              <span className="eyebrow flex items-center gap-1.5 truncate" title={CURRENCY_LABEL[c]}>
                <CurrencyIcon c={c} size={13} /> {c.startsWith("dust") ? <span className="font-sans tracking-normal">{STARS[DUST_TIERS.indexOf(c)]}</span> : CURRENCY_LABEL[c]}
              </span>
              <input
                type="number"
                min={0}
                value={wallet[c] ?? ""}
                placeholder="0"
                onChange={(e) => setWallet((w) => ({ ...w, [c]: Math.max(0, Math.floor(Number(e.target.value) || 0)) }))}
                className="mt-1 h-9 w-full rounded-lg border border-white/[0.08] bg-black/30 px-2.5 font-mono text-sm text-white placeholder:text-slate-600 focus:border-ice/50 focus:outline-none"
              />
              {withBurns && burns[c] ? <span className="mt-0.5 block font-mono text-[10.5px] text-keep">+{fmt(burns[c]!)} from burns</span> : null}
            </label>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Switch checked={withBurns} onChange={setWithBurns} label={`Count my Burn pile too (${burnPile.length} cards)`} />
          <span className="text-xs text-slate-500">Each burn gives 1 dust of the card&apos;s quality plus its burn value in gold.</span>
        </div>
      </Panel>

      <Panel
        n="02"
        icon="items"
        title="Items"
        subtitle="Set how many you want. “Can buy” uses what you have above."
        right={
          <button type="button" onClick={() => setEditing("new")} className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-slate-200">
            <Icon name="items" size={13} /> Add item
          </button>
        }
      >
        <div className="overflow-hidden rounded-xl border border-white/[0.06]">
          <table className="w-full text-sm">
            <thead className="bg-white/[0.03] text-left">
              <tr className="eyebrow">
                <th className="px-3 py-2 font-normal">Item</th>
                <th className="px-3 py-2 font-normal">Price</th>
                <th className="px-3 py-2 text-right font-normal">Can buy</th>
                <th className="px-3 py-2 font-normal">Want</th>
                <th className="px-3 py-2 font-normal">Command</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {items.map((it) =>
                editing === it.id ? (
                  <tr key={it.id}>
                    <td colSpan={6} className="p-3">
                      <ItemEditor item={it} onSave={saveItem} onCancel={() => setEditing(null)} onDelete={() => deleteItem(it.id)} />
                    </td>
                  </tr>
                ) : (
                  <tr key={it.id} className="align-middle">
                    <td className="px-3 py-2.5">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-ice">
                          <Icon name={(it.icon ?? (it.gives ? "dust" : "items")) as IconName} size={16} />
                        </span>
                        <div>
                          <p className="font-medium text-white">{it.name}</p>
                          <p className="text-[11px] text-slate-500" title={`Price source: ${it.source}`}>
                            {it.note}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Price cost={it.cost} />
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">{fmtMax(maxAffordable(it, have))}</td>
                    <td className="px-3 py-2.5">
                      <Stepper value={qty[it.id] ?? 0} onChange={(n) => setQty((q) => ({ ...q, [it.id]: n }))} max={maxAffordable(it, have)} />
                    </td>
                    <td className="px-3 py-2.5">
                      <CmdChip text={cmd.buy(it.buy)} />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button type="button" onClick={() => setEditing(it.id)} className="text-xs text-slate-500 hover:text-white">
                        Edit
                      </button>
                    </td>
                  </tr>
                ),
              )}
              {editing === "new" && (
                <tr>
                  <td colSpan={6} className="p-3">
                    <ItemEditor
                      item={{ id: `item-${Date.now().toString(36)}`, name: "", buy: "", shop: "item", cost: [{ currency: "gold", amount: 0 }], note: "", source: "you" }}
                      onSave={saveItem}
                      onCancel={() => setEditing(null)}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">Only prices seen in the shop or on the Karuta wiki are filled in. Add the rest from k!shop with “+ Add item”.</p>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel n="03" icon="cart" title="Basket" subtitle="Total price and what you have left.">
          {Object.keys(cost).length === 0 ? (
            <p className="text-sm text-slate-500">Nothing picked yet. Use the + buttons in Items.</p>
          ) : (
            <>
              <ul className="space-y-1.5 text-sm">
                {CURRENCIES.filter((c) => cost[c]).map((c) => (
                  <li key={c} className="flex items-center justify-between rounded-lg bg-black/20 px-3 py-1.5">
                    <span className="flex items-center gap-2 text-slate-300">
                      <CurrencyIcon c={c} /> {CURRENCY_LABEL[c]}
                    </span>
                    <span className="font-mono tabular-nums">
                      <span className="text-white">{fmt(cost[c]!)}</span> <span className="text-slate-500">of {fmt(have[c] ?? 0)}</span>{" "}
                      <span className={(left[c] ?? 0) < 0 ? "text-burn" : "text-keep"}>→ {(left[c] ?? 0) < 0 ? `short ${fmt(-(left[c] ?? 0))}` : `${fmt(left[c] ?? 0)} left`}</span>
                    </span>
                  </li>
                ))}
              </ul>
              {short.length > 0 && <p className="mt-2 text-xs text-burn">Not enough {short.map((c) => CURRENCY_LABEL[c]).join(", ")}.</p>}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <CopyButton text={lines.join("\n")} label={`Copy ${lines.length} k!buy line${lines.length === 1 ? "" : "s"}`} primary />
                <button type="button" onClick={() => setQty({})} className="text-xs text-slate-500 hover:text-white">
                  Clear basket
                </button>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">One line per purchase, since Karuta&apos;s amount syntax isn&apos;t confirmed. Paste them one at a time.</p>
            </>
          )}
        </Panel>

        <DustPlanner have={have} items={items} />
      </div>
    </div>
  );
}

const fmtMax = (n: number) => (n === Infinity ? "∞" : fmt(n));

/** Paste the k!inventory message; balances update at once. */
function InventoryPaste({ wallet, onApply }: { wallet: Wallet; onApply: (w: Wallet) => void }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const apply = (t: string) => {
    const p = parseInventory(t);
    if (!p.lines) {
      setMsg({ ok: false, text: "No items found. Copy the whole k!inventory message (lines like “💰 4,971 · gold · Gold”)." });
      return sfx.error();
    }
    const next = applyInventory(wallet, p);
    onApply(next);
    const changed = CURRENCIES.filter((c) => (next[c] ?? 0) !== (wallet[c] ?? 0));
    setMsg({
      ok: true,
      text:
        `Updated ${changed.length ? changed.map((c) => `${CURRENCY_LABEL[c]} ${fmt(wallet[c] ?? 0)} → ${fmt(next[c] ?? 0)}`).join(", ") : "nothing (same as before)"}.` +
        (p.complete ? "" : " Only part of your inventory was pasted, so currencies not in it were left as they were.") +
        (p.other.length ? ` Not tracked here: ${p.other.map((o) => `${o.qty} ${o.name}`).join(", ")}.` : ""),
    });
    setText("");
    sfx.success();
  };
  return (
    <div className="mb-4">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          const t = e.clipboardData.getData("text");
          if (/·/.test(t)) {
            e.preventDefault();
            apply(t);
          }
        }}
        rows={text ? 6 : 2}
        placeholder={"Paste k!inventory here (Ctrl+V), e.g.\n💰 4,971 · gold · Gold   ✨ 184 · good dust · Dust (★★☆☆)"}
        className="w-full resize-y rounded-xl border border-dashed border-ice/25 bg-ice/[0.03] px-3.5 py-2.5 font-mono text-xs text-slate-200 placeholder:font-sans placeholder:text-slate-500 focus:border-ice/60 focus:outline-none"
      />
      {text && (
        <button type="button" onClick={() => apply(text)} className="btn-flame mt-2 inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white">
          <Icon name="check" size={13} /> Update balances
        </button>
      )}
      {msg && <p className={`mt-2 text-xs ${msg.ok ? "text-keep" : "text-burn"}`}>{msg.text}</p>}
    </div>
  );
}

/** Mint dust: how many you can make, and what a target needs. */
function DustPlanner({ have, items }: { have: Wallet; items: ShopItem[] }) {
  const dustItems = items.filter((i) => i.gives);
  const [pick, setPick] = useState("mint-dust");
  const mint = dustItems.find((i) => i.id === pick) ?? dustItems[0];
  const [target, setTarget] = useState(10);
  if (!mint) return null;
  const can = maxAffordable(mint, have);
  return (
    <Panel n="04" icon="calculator" title="Dust calculator" subtitle={`${mint.name} costs ${mint.cost.map((c) => `${c.amount} ${CURRENCY_LABEL[c.currency]}`).join(" + ")}.`}>
      <p className="text-sm text-slate-300">
        You can buy <span className="font-mono text-lg font-semibold text-white">{fmtMax(can)}</span> {mint.name} now
        {can > 0 && can !== Infinity && (
          <>
            {" "}
            (uses {mint.cost.map((c) => `${fmt(c.amount * can)} ${CURRENCY_LABEL[c.currency]}`).join(" + ")})
          </>
        )}
        .
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-slate-300">
        I want
        <input
          type="number"
          min={1}
          value={target}
          onChange={(e) => setTarget(Math.max(1, Math.min(10_000, Math.floor(Number(e.target.value) || 1))))}
          className="h-8 w-20 rounded-lg border border-white/[0.08] bg-black/30 px-2 font-mono text-white focus:border-ice/50 focus:outline-none"
        />
        <select value={mint.id} onChange={(e) => setPick(e.target.value)} className="h-8 rounded-lg border border-white/[0.08] bg-black/60 px-2 text-sm text-white focus:border-ice/50 focus:outline-none">
          {dustItems.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        :
      </div>
      <ul className="mt-2 space-y-1 text-sm">
        {mint.cost.map((c) => {
          const need = c.amount * target;
          const gap = need - (have[c.currency] ?? 0);
          return (
            <li key={c.currency} className="flex justify-between rounded-lg bg-black/20 px-3 py-1.5">
              <span className="flex items-center gap-2">
                <CurrencyIcon c={c.currency} /> {CURRENCY_LABEL[c.currency]}
              </span>
              <span className="font-mono tabular-nums">
                {fmt(need)} needed · {gap > 0 ? <span className="text-burn">burn {fmt(gap)} more card{gap === 1 ? "" : "s"} of that quality</span> : <span className="text-keep">covered</span>}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-3">
        <CmdChip text={cmd.buy(mint.buy)} />
      </div>
    </Panel>
  );
}

function Price({ cost }: { cost: Cost[] }) {
  if (!cost.length) return <span className="text-slate-500">free</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {cost.map((c) => (
        <span key={c.currency} className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-black/25 px-2 py-0.5 font-mono text-[11px] text-slate-200">
          <CurrencyIcon c={c.currency} size={12} /> {fmt(c.amount)} {CURRENCY_LABEL[c.currency]}
        </span>
      ))}
    </span>
  );
}

function Stepper({ value, onChange, max }: { value: number; onChange: (n: number) => void; max: number }) {
  const set = (n: number) => onChange(Math.max(0, Math.min(9999, n)));
  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" onClick={() => set(value - 1)} className="h-7 w-7 rounded-full border border-white/[0.08] text-slate-300 hover:text-white" aria-label="One less">
        −
      </button>
      <input
        type="number"
        min={0}
        value={value}
        onChange={(e) => set(Math.floor(Number(e.target.value) || 0))}
        className="h-7 w-14 rounded-lg border border-white/[0.08] bg-black/30 text-center font-mono text-xs text-white focus:border-ice/50 focus:outline-none"
      />
      <button type="button" onClick={() => set(value + 1)} className="h-7 w-7 rounded-full border border-white/[0.08] text-slate-300 hover:text-white" aria-label="One more">
        +
      </button>
      {max !== Infinity && max > 0 && (
        <button type="button" onClick={() => set(max)} className="ml-1 text-[11px] text-ice hover:underline" title="As many as you can afford">
          max
        </button>
      )}
    </span>
  );
}

function ItemEditor({ item, onSave, onCancel, onDelete }: { item: ShopItem; onSave: (i: ShopItem) => void; onCancel: () => void; onDelete?: () => void }) {
  const [it, setIt] = useState<ShopItem>(item);
  const input = "h-8 rounded-lg border border-white/[0.08] bg-black/30 px-2 text-sm text-white placeholder:text-slate-600 focus:border-ice/50 focus:outline-none";
  const setCost = (i: number, patch: Partial<Cost>) => setIt({ ...it, cost: it.cost.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const valid = it.name.trim() && it.buy.trim();
  return (
    <div className="space-y-3 rounded-xl border border-ice/20 bg-ice/[0.03] p-3">
      <div className="flex flex-wrap gap-2">
        <input value={it.name} onChange={(e) => setIt({ ...it, name: e.target.value })} placeholder="Name, e.g. Bandage" className={`${input} w-48`} />
        <span className="self-center font-mono text-xs text-slate-500">k!buy</span>
        <input value={it.buy} onChange={(e) => setIt({ ...it, buy: e.target.value })} placeholder="bandage" className={`${input} w-40 font-mono`} />
        <input value={it.note} onChange={(e) => setIt({ ...it, note: e.target.value })} placeholder="What it does (optional)" className={`${input} min-w-48 flex-1`} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="eyebrow">Price</span>
        {it.cost.map((c, i) => (
          <span key={i} className="inline-flex items-center gap-1">
            <input type="number" min={0} value={c.amount} onChange={(e) => setCost(i, { amount: Math.max(0, Number(e.target.value) || 0) })} className={`${input} w-20 font-mono`} />
            <select value={c.currency} onChange={(e) => setCost(i, { currency: e.target.value as Currency })} className={`${input} bg-black/60`}>
              {CURRENCIES.map((k) => (
                <option key={k} value={k}>
                  {CURRENCY_LABEL[k]}
                </option>
              ))}
            </select>
            <button type="button" onClick={() => setIt({ ...it, cost: it.cost.filter((_, j) => j !== i) })} className="px-1 text-slate-500 hover:text-burn" aria-label="Remove price part">
              ×
            </button>
          </span>
        ))}
        <button type="button" onClick={() => setIt({ ...it, cost: [...it.cost, { currency: "gold", amount: 0 }] })} className="text-xs text-ice hover:underline">
          + add
        </button>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" disabled={!valid} onClick={() => onSave({ ...it, name: it.name.trim(), buy: it.buy.trim().replace(/^k!buy\s+/i, ""), cost: it.cost.filter((c) => c.amount > 0), source: item.source === "you" ? "you" : `${item.source} (edited)` })} className="btn-flame inline-flex h-8 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-white disabled:opacity-40">
          <Icon name="check" size={13} /> Save
        </button>
        <button type="button" onClick={onCancel} className="text-xs text-slate-400 hover:text-white">
          Cancel
        </button>
        {onDelete && (
          <button type="button" onClick={onDelete} className="ml-auto text-xs text-slate-500 hover:text-burn">
            Remove item
          </button>
        )}
      </div>
    </div>
  );
}

