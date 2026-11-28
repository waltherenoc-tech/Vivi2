import { tr } from "@/lib/i18n";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center">
      <div className="mb-5 grid h-16 w-16 place-items-center rounded-[22px] bg-volt/10">
        <Icon className="h-7 w-7 text-volt" />
      </div>
      <h2 className="font-display text-xl font-bold tracking-tight">{tr(title)}</h2>
      <p className="mt-2 text-sm leading-relaxed text-fog">{tr(body)}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
