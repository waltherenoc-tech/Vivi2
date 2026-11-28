import { currentLang, tr } from "./i18n";

export function formatCount(n: number): string {
  if (n < 1000) return String(n);
  const units = [
    { v: 1e9, s: "B" },
    { v: 1e6, s: "M" },
    { v: 1e3, s: "K" },
  ];
  for (const u of units) {
    if (n >= u.v) {
      const x = n / u.v;
      return `${x >= 100 ? Math.round(x) : Number(x.toFixed(1))}${u.s}`;
    }
  }
  return String(n);
}

export function formatViews(n: number): string {
  return n === 1 ? tr("1 view") : tr("{n} views", { n: formatCount(n) });
}

export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h ? String(m).padStart(2, "0") : String(m);
  return `${h ? `${h}:` : ""}${mm}:${String(sec).padStart(2, "0")}`;
}

export function timeAgo(iso: string, now: number = Date.now()): string {
  const diff = Math.max(0, now - new Date(iso).getTime());
  const min = 60_000;
  const hour = 60 * min;
  const day = 24 * hour;
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [365 * day, "year"],
    [30 * day, "month"],
    [7 * day, "week"],
    [day, "day"],
    [hour, "hour"],
    [min, "minute"],
  ];
  const rtf = new Intl.RelativeTimeFormat(currentLang(), { numeric: "always" });
  for (const [ms, unit] of steps) {
    if (diff >= ms) return rtf.format(-Math.floor(diff / ms), unit);
  }
  return tr("just now");
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(currentLang() === "es" ? "es-US" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
