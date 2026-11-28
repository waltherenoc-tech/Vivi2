"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/format";

/** Click-to-open menu that closes on outside click or Escape. */
export function Popover({
  trigger,
  children,
  align = "right",
  className,
  label,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "left" | "right";
  className?: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={root} className="relative">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          role="menu"
          aria-label={label}
          className={cn(
            "absolute top-full z-[70] mt-2 animate-pop overflow-hidden rounded-xl border border-steel bg-graphite py-1.5 shadow-2xl shadow-black/70",
            align === "right" ? "right-0" : "left-0",
            className,
          )}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ icon: Icon, children, onClick, href }: { icon?: React.ComponentType<{ className?: string }>; children: ReactNode; onClick?: () => void; href?: string }) {
  const cls = "flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-paper hover:bg-steel focus-visible:bg-steel focus-visible:outline-none";
  const inner = (
    <>
      {Icon && <Icon className="h-[18px] w-[18px] text-fog" />}
      <span className="flex-1">{children}</span>
    </>
  );
  if (href)
    return (
      <Link role="menuitem" href={href} onClick={onClick} className={cls}>
        {inner}
      </Link>
    );
  return (
    <button role="menuitem" type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}
