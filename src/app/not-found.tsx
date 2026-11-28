import { tr } from "@/lib/i18n";
import Link from "next/link";
import { LogoMark } from "@/components/brand/Logo";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
      <LogoMark className="h-12 w-12 opacity-60" />
      <h1 className="mt-6 font-display text-3xl font-extrabold tracking-tight">{tr("This page isn't here")}</h1>
      <p className="mt-2 text-fog">{tr("The video or channel may have been removed, or the link is mistyped.")}</p>
      <Link href="/" className="mt-6 inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-volt-ink">{tr("Back to Home")}</Link>
    </div>
  );
}
