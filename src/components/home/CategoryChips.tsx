"use client";


import { tr } from "@/lib/i18n";
import { CATEGORIES, type Category } from "@/lib/types";
import { cn } from "@/lib/format";

export function CategoryChips({ value, onChange }: { value: Category | "All"; onChange: (c: Category | "All") => void }) {
  const all: (Category | "All")[] = ["All", ...CATEGORIES];
  return (
    <div className="sticky top-[var(--header-h)] z-20 -mx-4 bg-ink/85 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6">
      <div role="tablist" aria-label={tr("Categories")} className="no-scrollbar flex gap-2 overflow-x-auto">
        {all.map((c) => {
          const active = c === value;
          return (
            <button
              key={c}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(c)}
              className={cn(
                "h-9 shrink-0 rounded-full px-4 text-sm font-semibold transition-colors",
                active ? "bg-volt text-volt-ink" : "bg-charcoal text-paper ring-1 ring-steel hover:ring-mist",
              )}
            >
              {tr(c)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
