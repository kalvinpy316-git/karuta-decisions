"use client";
import { useMemo, useState } from "react";
import { useStored } from "@/components/useStored";
import { useCollection } from "@/components/useCollection";
import { CopyButton, PageHeader, Segmented, fmt } from "@/components/ui";
import { CurrencyIcon, Panel } from "@/components/ToolsUi";
import { Icon } from "@/components/icons";
import { CURRENCIES, CURRENCY_LABEL, type Currency, type Wallet } from "@/lib/shop";
import { parseCodes } from "@/lib/tags";
import { rules } from "@/rules";
import { sfx } from "@/lib/sfx";

/**
 * What one of each currency is worth in gold, as you set it. Karuta has no fixed exchange rate:
 * players trade at whatever their server agrees on, so the app starts empty instead of guessing.
 */
type Rates = Partial<Record<Currency, number>>;

const num = "h-9 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 font-mono text-sm text-white placeholder:text-slate-600 focus:border-ice/50 focus:outline-none";
const sel = "h-9 rounded-lg border border-white/[0.08] bg-black/60 px-2 text-sm text-white focus:border-ice/50 focus:outline-none";
/** Up to 4 decimals, no trailing zeros. */
const nice = (n: number) => (Number.isFinite(n) ? (Math.abs(n) >= 1000 ? fmt(Math.round(n)) : String(Number(n.toFixed(4)))) : "—");

export default function ConvertPage() {
  const { value: stored, update } = useStored<Rates | null>("rates", null);
  const rates: Rates = useMemo(() => ({ ...(stored ?? {}), gold: 1 }), [stored]);
  const setRate = (c: Currency, v: number | undefined) => update((r) => ({ ...(r ?? {}), [c]: v && v > 0 ? v : undefined }));

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Tools · converters"
        title="Handy"
        accent="converters"
        subtitle="Exchange rates you set, what your inventory is worth, vote tickets, and a card-code cleaner. Nothing here talks to Discord."
      />
      <RatesPanel rates={rates} setRate={setRate} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Converter rates={rates} />
        <GemTicket rates={rates} setRate={setRate} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <WalletWorth rates={rates} />
        <VotePlanner />
      </div>
      <CodeCleaner />
    </div>
  );
}

function RatesPanel({ rates, setRate }: { rates: Rates; setRate: (c: Currency, v: number | undefined) => void }) {
  const [a, setA] = useState(1);
  const [x, setX] = useState<Currency>("ticket");
  const [b, setB] = useState(0);
  const [y, setY] = useState<Currency>("gold");
  // "I traded 1 ticket for 900 gold": the rate of x follows from y's.
  const learn = () => {
    if (!(a > 0 && b > 0) || x === y) return;
    if (x === "gold") setRate(y, a / b);
    else if (rates[y]) setRate(x, (b * rates[y]!) / a);
    else return sfx.error();
    sfx.success();
  };
  const ys = !rates[y] && x !== "gold";
  return (
    <Panel n="01" icon="coin" title="Your rates" subtitle="What one of each is worth in gold on your server. Saved for every profile. Leave a box empty if you don't trade it.">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {CURRENCIES.filter((c) => c !== "gold").map((c) => (
          <label key={c} className="block">
            <span className="eyebrow flex items-center gap-1.5 truncate" title={CURRENCY_LABEL[c]}>
              <CurrencyIcon c={c} size={13} /> <span className="truncate font-sans tracking-normal">{CURRENCY_LABEL[c]}</span>
            </span>
            <input
              type="number"
              min={0}
              step="any"
              value={rates[c] ?? ""}
              placeholder="gold"
              onChange={(e) => setRate(c, Number(e.target.value) || undefined)}
              className={`mt-1 w-full ${num}`}
            />
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2.5 text-sm text-slate-300">
        <Icon name="swap" size={15} className="text-ice" /> Learn a rate from a trade: I gave
        <input type="number" min={0} value={a} onChange={(e) => setA(Number(e.target.value))} className={`w-20 ${num}`} />
        <CurSelect value={x} onChange={setX} />
        for
        <input type="number" min={0} value={b} onChange={(e) => setB(Number(e.target.value))} className={`w-24 ${num}`} />
        <CurSelect value={y} onChange={setY} />
        <button type="button" onClick={learn} disabled={!(a > 0 && b > 0) || x === y || ys} className="btn-glass h-8 rounded-full px-3 text-xs text-slate-200 disabled:opacity-40">
          Set rate
        </button>
        {ys && <span className="text-[11px] text-amber-300">Set a rate for {CURRENCY_LABEL[y]} first.</span>}
      </div>
    </Panel>
  );
}

function CurSelect({ value, onChange }: { value: Currency; onChange: (c: Currency) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Currency)} className={sel}>
      {CURRENCIES.map((c) => (
        <option key={c} value={c}>
          {CURRENCY_LABEL[c]}
        </option>
      ))}
    </select>
  );
}

/** Any currency to any other, through gold. */
function Converter({ rates }: { rates: Rates }) {
  const [amount, setAmount] = useState(100);
  const [from, setFrom] = useState<Currency>("gem");
  const [to, setTo] = useState<Currency>("ticket");
  const ok = rates[from] && rates[to];
  const out = ok ? (amount * rates[from]!) / rates[to]! : NaN;
  return (
    <Panel n="02" icon="swap" title="Convert" subtitle="Uses your rates above.">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <input type="number" min={0} value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value) || 0))} className={`w-28 ${num}`} />
        <CurSelect value={from} onChange={setFrom} />
        <button type="button" onClick={() => (setFrom(to), setTo(from), sfx.tick())} className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-white/[0.06] hover:text-white" title="Swap" aria-label="Swap">
          <Icon name="swap" size={16} />
        </button>
        <CurSelect value={to} onChange={setTo} />
      </div>
      <p className="mt-4 flex items-baseline gap-2">
        <span className="font-mono text-3xl font-semibold tabular-nums text-white">{ok ? nice(out) : "—"}</span>
        <span className="text-sm text-slate-400">{CURRENCY_LABEL[to]}</span>
      </p>
      {!ok && <p className="mt-1 text-xs text-amber-300">Set a gold rate for {[from, to].filter((c) => !rates[c]).map((c) => CURRENCY_LABEL[c]).join(" and ")} first.</p>}
    </Panel>
  );
}

/** Gems ↔ tickets: the ratio both ways, and a quick table. */
function GemTicket({ rates, setRate }: { rates: Rates; setRate: (c: Currency, v: number | undefined) => void }) {
  const g = rates.gem, t = rates.ticket;
  const [ratio, setRatio] = useState("");
  // Typing "1:5" (gems:tickets) sets the gem rate from the ticket rate.
  const applyRatio = () => {
    const m = ratio.match(/^\s*([\d.]+)\s*[:/]\s*([\d.]+)\s*$/);
    if (!m || !t) return sfx.error();
    const gems = Number(m[1]), tickets = Number(m[2]);
    if (!(gems > 0 && tickets > 0)) return sfx.error();
    setRate("gem", (tickets * t) / gems);
    setRatio("");
    sfx.success();
  };
  const ticketsPerGem = g && t ? g / t : NaN;
  return (
    <Panel n="03" icon="gem" title="Gem : ticket" subtitle="How many of one buys the other, from your rates.">
      {g && t ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2.5">
              <p className="eyebrow flex items-center gap-1.5"><CurrencyIcon c="gem" size={12} /> 1 gem =</p>
              <p className="mt-1 font-mono text-xl font-semibold text-white">{nice(ticketsPerGem)} <span className="text-sm font-normal text-slate-400">tickets</span></p>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-black/20 px-3 py-2.5">
              <p className="eyebrow flex items-center gap-1.5"><CurrencyIcon c="ticket" size={12} /> 1 ticket =</p>
              <p className="mt-1 font-mono text-xl font-semibold text-white">{nice(1 / ticketsPerGem)} <span className="text-sm font-normal text-slate-400">gems</span></p>
            </div>
          </div>
          <table className="mt-3 w-full text-sm">
            <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
              {[1, 5, 10, 25, 50, 100].map((n) => (
                <tr key={n}>
                  <td className="py-1 text-slate-300">{n} tickets</td>
                  <td className="py-1 text-right text-white">{nice(n / ticketsPerGem)} gems</td>
                  <td className="py-1 pl-6 text-slate-300">{n} gems</td>
                  <td className="py-1 text-right text-white">{nice(n * ticketsPerGem)} tickets</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="text-sm text-slate-400">Set gold rates for Gems and Tickets above to see the ratio.</p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
        Or type a ratio (gems : tickets)
        <input value={ratio} onChange={(e) => setRatio(e.target.value)} onKeyDown={(e) => e.key === "Enter" && applyRatio()} placeholder="1:3" className={`w-20 ${num} h-8! text-xs`} />
        <button type="button" disabled={!t} onClick={applyRatio} className="btn-glass h-8 rounded-full px-3 text-xs text-slate-200 disabled:opacity-40" title={t ? "Sets the gem rate from your ticket rate" : "Set a ticket rate first"}>
          Use ratio
        </button>
      </div>
    </Panel>
  );
}

/** Your saved balances (Tools → Shop) in gold. */
function WalletWorth({ rates }: { rates: Rates }) {
  const { value: wallet } = useStored<Wallet>("wallet", {});
  const rows = CURRENCIES.filter((c) => (wallet?.[c] ?? 0) > 0);
  const priced = rows.filter((c) => rates[c]);
  const total = priced.reduce((s, c) => s + (wallet[c] ?? 0) * rates[c]!, 0);
  return (
    <Panel n="04" icon="wallet" title="Inventory worth" subtitle="Your balances from Tools → Shop, in gold.">
      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">No balances yet. Paste your k!inventory in Tools → Shop.</p>
      ) : (
        <>
          <ul className="space-y-1 text-sm">
            {rows.map((c) => (
              <li key={c} className="flex items-center justify-between rounded-lg bg-black/20 px-3 py-1.5">
                <span className="flex items-center gap-2 text-slate-300">
                  <CurrencyIcon c={c} /> {fmt(wallet[c] ?? 0)} {CURRENCY_LABEL[c]}
                </span>
                <span className="font-mono tabular-nums text-slate-200">{rates[c] ? `${nice((wallet[c] ?? 0) * rates[c]!)} gold` : <span className="text-slate-600">no rate</span>}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex items-baseline justify-between">
            <span className="text-sm text-slate-400">Total{priced.length < rows.length ? " (priced items only)" : ""}</span>
            <span className="font-mono text-2xl font-semibold text-amber-200">{nice(total)} gold</span>
          </p>
        </>
      )}
    </Panel>
  );
}

/** k!vote gives 1 ticket every 12 hours, 2 on Friday–Sunday (Karuta's top.gg page). */
function VotePlanner() {
  const [goal, setGoal] = useState(50);
  const [have, setHave] = useState(0);
  const [twice, setTwice] = useState<"both" | "one">("both");
  // Walk day by day from today, counting the votes you'd make.
  const { days, date } = useMemo(() => {
    let got = have, d = 0;
    const per = twice === "both" ? 2 : 1;
    const day = new Date();
    while (got < goal && d < 3650) {
      const wd = (day.getDay() + d) % 7; // 0 Sun … 6 Sat
      got += per * (wd === 5 || wd === 6 || wd === 0 ? 2 : 1);
      d++;
    }
    return { days: d, date: new Date(Date.now() + d * 86_400_000) };
  }, [goal, have, twice]);
  const week = (twice === "both" ? 2 : 1) * (4 + 3 * 2);
  return (
    <Panel n="05" icon="ticket" title="Vote tickets" subtitle="k!vote every 12 hours: 1 ticket, or 2 on Friday to Sunday.">
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
        I have <input type="number" min={0} value={have} onChange={(e) => setHave(Math.max(0, Number(e.target.value) || 0))} className={`w-20 ${num}`} />
        and want <input type="number" min={1} value={goal} onChange={(e) => setGoal(Math.max(1, Number(e.target.value) || 1))} className={`w-20 ${num}`} /> tickets
      </div>
      <div className="mt-3">
        <Segmented value={twice} onChange={setTwice} options={[{ value: "both", label: "Vote twice a day" }, { value: "one", label: "Once a day" }]} />
      </div>
      <p className="mt-4 text-sm text-slate-300">
        {have >= goal ? (
          <span className="text-keep">You already have enough.</span>
        ) : (
          <>
            About <span className="font-mono text-2xl font-semibold text-white">{days}</span> day{days === 1 ? "" : "s"}: around{" "}
            <span className="text-white">{date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}</span>.
          </>
        )}
      </p>
      <p className="mt-1 text-xs text-slate-500">That pace is {week} tickets a week.</p>
    </Panel>
  );
}

/** Paste anything with card codes in it (a k!collection page, a list, a chat message) and get clean command lines. */
function CodeCleaner() {
  const { data } = useCollection();
  const [text, setText] = useState("");
  const [cmdName, setCmdName] = useState("k!burn");
  const [per, setPer] = useState(rules.codesPerCommand);
  const known = useMemo(() => new Set(data?.cards.map((c) => c.code) ?? []), [data]);
  const all = parseCodes(text);
  // When a ksheet is loaded, only real card codes count (words like "gold" would match otherwise).
  const codes = known.size ? all.filter((c) => known.has(c)) : all;
  const lines: string[] = [];
  for (let i = 0; i < codes.length; i += Math.max(1, per)) lines.push(`${cmdName.trim()} ${codes.slice(i, i + per).join(rules.codeSeparator)}`.trim());
  return (
    <Panel n="06" icon="cards" title="Card code cleaner" subtitle="Paste any text with card codes in it. Get them de-duplicated, comma-separated, and split into commands.">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder="Paste a k!collection page, a list of codes, a message…"
        className="w-full resize-y rounded-xl border border-white/[0.08] bg-black/25 px-3.5 py-2.5 font-mono text-xs text-slate-200 placeholder:font-sans placeholder:text-slate-600 focus:border-ice/50 focus:outline-none"
      />
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-300">
        Command
        <input value={cmdName} onChange={(e) => setCmdName(e.target.value)} list="code-cmds" className={`w-40 ${num}`} />
        <datalist id="code-cmds">
          <option value="k!burn" />
          <option value="k!tag keep" />
          <option value="k!view" />
          <option value="k!multitrade" />
          <option value="" />
        </datalist>
        codes per line
        <input type="number" min={1} max={100} value={per} onChange={(e) => setPer(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} className={`w-20 ${num}`} />
        <span className="ml-auto text-xs text-slate-500">
          {codes.length} code{codes.length === 1 ? "" : "s"}
          {known.size && all.length > codes.length ? ` (${all.length - codes.length} words that aren't your cards ignored)` : ""}
        </span>
      </div>
      {lines.length > 0 && (
        <>
          <pre className="mt-3 max-h-48 overflow-auto rounded-xl border border-white/[0.06] bg-black/30 p-3 font-mono text-xs text-slate-300">{lines.join("\n")}</pre>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={lines.join("\n")} label={`Copy ${lines.length} line${lines.length === 1 ? "" : "s"}`} primary />
            <CopyButton text={codes.join(rules.codeSeparator)} label="Copy codes only" />
          </div>
        </>
      )}
    </Panel>
  );
}
