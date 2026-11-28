"use client";


import { tr } from "@/lib/i18n";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, History, Search, X } from "lucide-react";
import { catalog } from "@/lib/services/catalog";
import { useLibrary } from "@/lib/store/library";
import { cn } from "@/lib/format";

export function SearchBar({ autoFocus = false, onDone, onBack }: { autoFocus?: boolean; onDone?: () => void; onBack?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const urlQuery = pathname === "/search" ? params.get("q") ?? "" : "";
  const { recentSearches, addRecentSearch, removeRecentSearch } = useLibrary();
  const [value, setValue] = useState(urlQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLFormElement>(null);
  const listId = useId();

  // Keep the box in sync when navigating between searches.
  const [lastUrlQuery, setLastUrlQuery] = useState(urlQuery);
  if (urlQuery !== lastUrlQuery) {
    setLastUrlQuery(urlQuery);
    setValue(urlQuery);
  }

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const trimmed = value.trim();
  const items: { text: string; recent: boolean }[] = trimmed
    ? catalog.suggest(trimmed, 8).map((text) => ({ text, recent: false }))
    : recentSearches.map((text) => ({ text, recent: true }));

  function go(q: string) {
    const t = q.trim();
    if (!t) return;
    addRecentSearch(t);
    setValue(t);
    setOpen(false);
    input.current?.blur();
    router.push(`/search?q=${encodeURIComponent(t)}`);
    onDone?.();
  }

  return (
    <form
      ref={root}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        go(active >= 0 && items[active] ? items[active].text : value);
      }}
      className="relative flex w-full items-center gap-2"
    >
      {onBack && (
        <button type="button" onClick={onBack} aria-label={tr("Close search")} className="rounded-full p-2 text-paper hover:bg-graphite">
          <ArrowLeft className="h-5 w-5" />
        </button>
      )}
      <div className="flex h-10 flex-1 items-center rounded-full border border-steel bg-charcoal transition-colors focus-within:border-volt/70">
        <Search className="ml-4 h-4 w-4 shrink-0 text-mist" />
        <input
          ref={input}
          value={value}
          onChange={(e) => { setValue(e.target.value); setOpen(true); setActive(-1); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(items.length - 1, a + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder={tr("Search videos, creators, playlists")}
          aria-label={tr("Search")}
          role="combobox"
          aria-expanded={open && items.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          maxLength={120}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-paper placeholder:text-mist focus:outline-none"
        />
        {value && (
          <button type="button" aria-label={tr("Clear search")} onClick={() => { setValue(""); input.current?.focus(); }} className="mr-1 rounded-full p-1.5 text-fog hover:bg-graphite hover:text-paper">
            <X className="h-4 w-4" />
          </button>
        )}
        <button type="submit" aria-label={tr("Search")} className="mr-1 grid h-8 w-12 place-items-center rounded-full bg-graphite text-paper hover:bg-steel">
          <Search className="h-4 w-4" />
        </button>
      </div>

      {open && items.length > 0 && (
        <ul id={listId} role="listbox" className={cn("absolute left-0 right-0 top-12 z-[70] animate-pop overflow-hidden rounded-2xl border border-steel bg-graphite py-2 shadow-2xl shadow-black/70", onBack && "left-11")}>
          {!trimmed && <li className="px-4 pb-1 pt-1 text-xs text-mist">{tr("Recent searches")}</li>}
          {items.map((it, i) => (
            <li key={it.text} role="option" aria-selected={i === active} className={cn("group flex items-center", i === active && "bg-steel")}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(it.text)} className="flex flex-1 items-center gap-3 px-4 py-2 text-left text-[15px] hover:bg-steel">
                {it.recent ? <History className="h-4 w-4 text-mist" /> : <Search className="h-4 w-4 text-mist" />}
                <span className="truncate">{it.text}</span>
              </button>
              {it.recent && (
                <button type="button" aria-label={tr("Remove {q} from recent searches", { q: it.text })} onMouseDown={(e) => e.preventDefault()} onClick={() => removeRecentSearch(it.text)} className="mr-2 rounded-full p-1.5 text-mist hover:bg-ink hover:text-paper">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
