const PATHS = {
  cards: (
    <>
      <rect x="3.5" y="5" width="11" height="15" rx="2" />
      <path d="M17.5 7.5l2.2.6a1.6 1.6 0 0 1 1.1 2l-2.9 10.3" />
    </>
  ),
  queue: (
    <>
      <rect x="4" y="9" width="16" height="11" rx="2" />
      <path d="M6.5 6h11M9 3h6" />
    </>
  ),
  export: (
    <>
      <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8" />
      <path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
    </>
  ),
  chevron: <path d="m9 6 6 6-6 6" />,
  eyedropper: (
    <>
      <path d="m14.5 6.5 3 3" />
      <path d="M16.5 4.5a2.1 2.1 0 0 1 3 3l-1.8 1.8-3-3z" />
      <path d="M14.7 6.3 5.8 15.2 5 19l3.8-.8 8.9-8.9" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.7 1.8-1.6 0-1.2-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5h2.2a3.8 3.8 0 0 0 3.8-3.8c0-4.2-3.8-7.5-8.5-7.5z" />
      <circle cx="7.8" cy="11.5" r="1" />
      <circle cx="10.2" cy="7.6" r="1" />
      <circle cx="14.6" cy="7.8" r="1" />
    </>
  ),
  download: (
    <>
      <path d="M12 3.5V15M7.5 10.5 12 15l4.5-4.5" />
      <path d="M5 17v1.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V17" />
    </>
  ),
  tag: (
    <>
      <path d="M3.5 12.2V4.8A1.3 1.3 0 0 1 4.8 3.5h7.4l8.3 8.3a1.3 1.3 0 0 1 0 1.8l-6.9 6.9a1.3 1.3 0 0 1-1.8 0z" />
      <circle cx="8.3" cy="8.3" r="1.5" />
    </>
  ),
  tools: (
    <>
      <path d="M14.7 6.3a4 4 0 0 0-5.2 5.2L4 17v3h3l5.5-5.5a4 4 0 0 0 5.2-5.2l-2.4 2.4-2.6-.6-.6-2.6z" />
    </>
  ),
  swap: (
    <>
      <path d="M4 8.5h13.5M14 5l3.5 3.5L14 12" />
      <path d="M20 15.5H6.5M10 12l-3.5 3.5L10 19" />
    </>
  ),
  bandage: (
    <>
      <rect x="2.8" y="8.5" width="18.4" height="7" rx="3.5" transform="rotate(-45 12 12)" />
      <path d="M10 10h.01M14 14h.01M10 14h.01M14 10h.01" />
    </>
  ),
  node: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  board: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M3.5 9h17M9 9v10.5M15 9v10.5" />
    </>
  ),
  play: <path d="M7 4.5v15l12-7.5z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  link: (
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </>
  ),
  changes: (
    <>
      <path d="M4 8h12.5M13 4.5 16.5 8 13 11.5" />
      <path d="M20 16H7.5M11 12.5 7.5 16l3.5 3.5" />
    </>
  ),
  shop: (
    <>
      <path d="M5 8h14l-1.2 11.2a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3z" />
      <path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" />
    </>
  ),
  cart: (
    <>
      <path d="M3.5 4.5h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h7.6a1.5 1.5 0 0 0 1.5-1.1l1.6-6.3H6.6" />
      <circle cx="10" cy="19.5" r="1.2" />
      <circle cx="17" cy="19.5" r="1.2" />
    </>
  ),
  wallet: (
    <>
      <path d="M4 7.5a2 2 0 0 1 2-2h11.5v3" />
      <rect x="4" y="8.5" width="16.5" height="11" rx="2" />
      <path d="M16 14h4.5" />
      <circle cx="16.5" cy="14" r=".6" />
    </>
  ),
  calculator: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="2" />
      <path d="M8 7.5h8M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15h.01M12 15h.01M15.5 15v2.5M8.5 18h.01M12 18h.01" />
    </>
  ),
  coin: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="5" />
      <path d="M12 9.5v5" />
    </>
  ),
  gem: (
    <>
      <path d="M7 4.5h10l3.5 4.5L12 20 3.5 9z" />
      <path d="M3.5 9h17M9.5 4.5 8 9l4 11 4-11-1.5-4.5" />
    </>
  ),
  ticket: (
    <>
      <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v2a2.5 2.5 0 0 0 0 5v2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5v-2a2.5 2.5 0 0 0 0-5z" />
      <path d="M14 6.5v1.5M14 11v2M14 16v1.5" />
    </>
  ),
  dust: (
    <>
      <path d="M12 3.5l1.6 4.4L18 9.5l-4.4 1.6L12 15.5l-1.6-4.4L6 9.5l4.4-1.6z" />
      <path d="M18.5 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7zM6 16.5l.5 1.2 1.2.5-1.2.5L6 20l-.5-1.3-1.2-.5 1.2-.5z" />
    </>
  ),
  glass: (
    <>
      <path d="M9.5 3.5h5M10 3.5v4.2L6.4 15.6A3 3 0 0 0 9.1 20h5.8a3 3 0 0 0 2.7-4.4L14 7.7V3.5" />
      <path d="M7.5 14h9" />
    </>
  ),
  items: (
    <>
      <path d="M4 8l8-4.5L20 8v8l-8 4.5L4 16z" />
      <path d="M4 8l8 4.5L20 8M12 12.5v8" />
    </>
  ),
  license: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <circle cx="9" cy="11" r="2" />
      <path d="M6 15.5a3 3 0 0 1 6 0M14.5 10h3.5M14.5 13.5h3.5" />
    </>
  ),
  album: (
    <>
      <path d="M5 4.5h11.5a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2z" />
      <path d="M5 17.5a2 2 0 0 1 2-2h11.5M9 8h6" />
    </>
  ),
  page: (
    <>
      <path d="M6.5 3.5h7l4 4v13h-11z" />
      <path d="M13.5 3.5v4h4M9.5 12h5M9.5 15.5h5" />
    </>
  ),
  bottle: (
    <>
      <path d="M10 3.5h4M10.5 3.5v3.5L8 10v9a1.5 1.5 0 0 0 1.5 1.5h5A1.5 1.5 0 0 0 16 19v-9l-2.5-3V3.5" />
      <path d="M8 13.5h8" />
    </>
  ),
  binder: (
    <>
      <rect x="4.5" y="3.5" width="15" height="17" rx="1.8" />
      <path d="M8 3.5v17M4.5 8h3.5M4.5 12h3.5M4.5 16h3.5M11 7.5h5.5v4.5H11z" />
    </>
  ),
  flip: (
    <>
      <path d="M12 4.5v15M12 4.5c-3-1.5-5.5-1.5-8 0v15c2.5-1.5 5-1.5 8 0M12 4.5c3-1.5 5.5-1.5 8 0v15c-2.5-1.5-5-1.5-8 0" />
    </>
  ),
  expand: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  stats: <path d="M4 20h16M6.5 20v-6M11 20V9M15.5 20v-8M20 20V5" />,
  worker: (
    <>
      <rect x="3.5" y="8" width="17" height="11.5" rx="2" />
      <path d="M9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2M3.5 13h17M11 12v2.5h2V12" />
    </>
  ),
  image: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="m20.5 16-5-5-9 8.5" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" />
      <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </>
  ),
  columns: <path d="M4 5h16v14H4zM9.5 5v14M14.5 5v14" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>
  ),
  /** Wishlists (Karuta shows them as a heart). */
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />,
  /** Burn value. */
  flame: <path d="M12 21c3.9 0 6.5-2.6 6.5-6.2 0-3.4-2.3-5.6-3.6-7.6-.4 1.6-1.3 2.6-2.4 3.1.2-3.3-1.1-6.2-3.5-7.8.3 3-1.6 4.9-3 6.9a7.6 7.6 0 0 0-.5 5.4C5.9 18.9 8.5 21 12 21z" />,
  shield: <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6z" />,
  star: <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />,
  sound: (
    <>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
      <path d="m16 9.5 5 5M21 9.5l-5 5" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "", size = 20, filled }: { name: IconName; className?: string; size?: number; filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  );
}
