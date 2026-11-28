import { cn } from "@/lib/format";

// Monogram palette: muted, distinct hues that sit well next to the lime accent.
const HUES = ["#3b4cca", "#b8336a", "#1f8a70", "#c2571a", "#6b3fa0", "#0f7cb5", "#9c7a16", "#a23b3b", "#2d6a4f", "#5c4dff"];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function Avatar({ name, src, size = 36, className }: { name: string; src?: string; size?: number; className?: string }) {
  const initials = name.split(/\s+/).filter((w) => /[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.38) };
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} className={cn("shrink-0 rounded-full object-cover", className)} style={style} />;
  }
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-bold text-white", className)}
      style={{ ...style, background: HUES[hash(name) % HUES.length] }}
    >
      {initials}
    </span>
  );
}
