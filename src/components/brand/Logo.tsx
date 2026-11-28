import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useId } from "react";
import { cn } from "@/lib/format";

/** Vivi2 mark: a camera lens that doubles as an eye, ringed in the purple → magenta → orange gradient. */
export function LogoMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("shrink-0", className)}>
      <defs>
        <linearGradient id={`lens-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7b2cff" />
          <stop offset=".55" stopColor="#ff1f8f" />
          <stop offset="1" stopColor="#ff7a1a" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="26" fill="none" stroke={`url(#lens-${id})`} strokeWidth="9" />
      <circle cx="32" cy="32" r="11.5" fill="var(--color-paper)" />
      <circle cx="36.2" cy="27.8" r="3.4" fill="var(--color-ink)" />
    </svg>
  );
}

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <Link href="/" aria-label={tr("Vivi2 home")} className={cn("flex items-center gap-2 rounded-md", className)}>
      <LogoMark className="h-8 w-8" />
      {!compact && <span className="font-brand text-[22px] font-semibold leading-none tracking-[-0.03em] text-paper">vivi2</span>}
    </Link>
  );
}
