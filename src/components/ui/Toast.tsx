"use client";


import { tr } from "@/lib/i18n";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Check, Info, AlertTriangle, X } from "lucide-react";

type Tone = "success" | "info" | "error";
interface ToastItem { id: number; text: string; tone: Tone; action?: { label: string; onClick: () => void } }

const Ctx = createContext<((text: string, opts?: { tone?: Tone; action?: ToastItem["action"] }) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id));
  const push = useCallback((text: string, opts: { tone?: Tone; action?: ToastItem["action"] } = {}) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-2), { id, text, tone: opts.tone ?? "success", action: opts.action }]);
    setTimeout(() => dismiss(id), 4200);
  }, []);
  const Icon = { success: Check, info: Info, error: AlertTriangle };
  return (
    <Ctx.Provider value={push}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--mobile-nav-h)+12px)] z-[80] flex flex-col items-center gap-2 px-4 md:bottom-6 md:left-6 md:right-auto md:items-start"
      >
        {items.map((t) => {
          const I = Icon[t.tone];
          return (
            <div key={t.id} role="status" className="pointer-events-auto flex max-w-sm animate-pop items-center gap-3 rounded-xl border border-steel bg-graphite py-2.5 pl-3 pr-2 text-sm shadow-2xl shadow-black/60">
              <I className={t.tone === "error" ? "h-4 w-4 text-danger" : "h-4 w-4 text-volt"} />
              <span className="flex-1">{tr(t.text)}</span>
              {t.action && (
                <button onClick={() => { t.action!.onClick(); dismiss(t.id); }} className="rounded-md px-2 py-1 font-medium text-volt hover:bg-steel">
                  {tr(t.action.label)}
                </button>
              )}
              <button aria-label={tr("Dismiss")} onClick={() => dismiss(t.id)} className="rounded-md p-1 text-fog hover:bg-steel hover:text-paper">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useToast must be used inside <ToastProvider>");
  return v;
}
