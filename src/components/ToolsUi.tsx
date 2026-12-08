"use client";
import { Icon, type IconName } from "./icons";
import { CURRENCY_ICON, DUST_TIERS, type Currency } from "@/lib/shop";

/** Gold, gems, tickets, glass and dust each get their own icon and colour. */
export const CURRENCY_TINT: Record<string, string> = { coin: "text-amber-300", gem: "text-fuchsia-300", ticket: "text-emerald-300", glass: "text-sky-200", dust: "text-violet-200" };
export function CurrencyIcon({ c, size = 14 }: { c: Currency; size?: number }) {
  const name = CURRENCY_ICON[c];
  const tier = DUST_TIERS.indexOf(c);
  return <Icon name={name} size={size} className={CURRENCY_TINT[name]} filled={name === "dust" && tier === 4} />;
}

export function Panel({ n, icon, title, subtitle, right, children }: { n: string; icon?: IconName; title: string; subtitle?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="glass rounded-2xl p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">{n}</p>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
            {icon && <Icon name={icon} size={18} className="text-ice" />}
            {title}
          </h2>
          {subtitle && <p className="text-sm text-slate-400">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}
