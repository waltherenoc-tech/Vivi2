"use client";


import { tr } from "@/lib/i18n";
import { useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Horizontal, snap-scrolling rail with arrow buttons on desktop and swipe on touch. */
export function Rail({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <div className="group/rail relative">
      <div ref={ref} role="list" aria-label={label} className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6">
        {children}
      </div>
      <button aria-label={tr("Scroll left")} onClick={() => scroll(-1)} className="absolute -left-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-steel bg-graphite/95 opacity-0 shadow-xl transition-opacity group-hover/rail:opacity-100 focus-visible:opacity-100 lg:grid">
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button aria-label={tr("Scroll right")} onClick={() => scroll(1)} className="absolute -right-3 top-1/2 hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-steel bg-graphite/95 opacity-0 shadow-xl transition-opacity group-hover/rail:opacity-100 focus-visible:opacity-100 lg:grid">
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
}

export function SectionHeader({ title, note, action }: { title: string; note?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-display text-[22px] font-bold leading-tight tracking-[-0.02em] sm:text-2xl">{title}</h2>
        {note && <p className="mt-0.5 text-[13px] text-fog">{note}</p>}
      </div>
      {action}
    </div>
  );
}
