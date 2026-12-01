"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/", "Cards"],
  ["/queue", "Decision queue"],
  ["/export", "Export"],
] as const;

export function Nav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1">
      {LINKS.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          className={`rounded-md px-3 py-1.5 text-sm ${
            path === href ? "bg-zinc-800 text-zinc-100" : "text-zinc-400 hover:text-zinc-100"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
