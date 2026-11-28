import { tr } from "@/lib/i18n";
import type { ReactNode } from "react";

export function PageHeader({ title, note, action }: { title: string; note?: string; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-[30px] font-extrabold leading-none tracking-[-0.035em] sm:text-4xl">{tr(title)}</h1>
        {note && <p className="mt-2 text-sm text-fog">{tr(note)}</p>}
      </div>
      {action}
    </header>
  );
}
