import { tr } from "@/lib/i18n";
export function VerifiedBadge({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} role="img" aria-label={tr("Verified creator")}>
      <path d="M8 .9l1.9 1.4 2.3-.2.7 2.2 1.9 1.4-.7 2.3.7 2.3-1.9 1.4-.7 2.2-2.3-.2L8 15.1l-1.9-1.4-2.3.2-.7-2.2L1.2 10.3l.7-2.3-.7-2.3 1.9-1.4.7-2.2 2.3.2L8 .9z" fill="var(--color-volt)" />
      <path d="M5.2 8.2l1.9 1.9 3.8-3.8" stroke="var(--color-volt-ink)" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
