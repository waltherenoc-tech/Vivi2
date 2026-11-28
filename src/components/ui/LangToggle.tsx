"use client";

import { tr } from "@/lib/i18n";

import { Languages } from "lucide-react";
import { useLang } from "@/lib/i18n-provider";
import { cn } from "@/lib/format";

/** English / Español switch. */
export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <div role="radiogroup" aria-label="Language / Idioma" className={cn("inline-flex items-center gap-1 rounded-full bg-graphite p-1 text-sm", className)}>
      <Languages className="mx-1.5 h-4 w-4 text-fog" aria-hidden />
      {(["en", "es"] as const).map((l) => (
        <button
          key={l}
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={cn("h-8 rounded-full px-3 font-semibold transition-colors", lang === l ? "bg-volt text-volt-ink" : "text-fog hover:text-paper")}
        >
          {l === "en" ? tr("English") : tr("Español")}
        </button>
      ))}
    </div>
  );
}
