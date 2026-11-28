import Link from "next/link";
import { cn } from "@/lib/format";

/** Vivi2 mark: a magenta tile with a rounded play glyph, and a second tile peeking behind (the "2"). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("shrink-0", className)}>
      <rect x="9" y="1" width="22" height="22" rx="7" fill="var(--color-volt)" opacity=".28" />
      <rect x="1" y="7" width="24" height="24" rx="8" fill="var(--color-volt)" />
      <path d="M10.2 13.6c0-1.3 1.4-2.1 2.5-1.4l6.4 4c1 .6 1 2.1 0 2.7l-6.4 4c-1.1.7-2.5-.1-2.5-1.4v-7.9Z" fill="#fff" />
    </svg>
  );
}

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <Link href="/" aria-label="Vivi2 home" className={cn("flex items-center gap-2 rounded-md", className)}>
      <LogoMark className="h-8 w-8" />
      {!compact && (
        <span className="font-brand text-[21px] font-bold leading-none tracking-[-0.03em] text-paper">
          vivi<sup className="ml-[1px] text-[12px] font-extrabold text-volt">2</sup>
        </span>
      )}
    </Link>
  );
}
