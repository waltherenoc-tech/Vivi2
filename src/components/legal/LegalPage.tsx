"use client";

import Link from "next/link";
import { useLang } from "@/lib/i18n-provider";

export type Doc = { title: string; intro: string; sections: [string, string[]][] };
const UPDATED = { en: "Last updated: November 28, 2026", es: "Última actualización: 28 de noviembre de 2026" };
const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

/** Renders a legal page in the reader's language. */
export function LegalPage({ en, es }: { en: Doc; es: Doc }) {
  const { lang } = useLang();
  const d = lang === "es" ? es : en;
  return (
    <article className="mx-auto max-w-[720px] px-4 pb-16 pt-8 sm:px-6">
      <h1 className="font-display text-[34px] font-extrabold leading-tight tracking-[-0.035em]">{d.title}</h1>
      <p className="mt-2 text-sm text-mist">{UPDATED[lang]}</p>
      <p className="mt-6 text-[16px] leading-relaxed text-fog">{d.intro}</p>
      {d.sections.map(([h, ps]) => (
        <section key={h} className="mt-8">
          <h2 className="font-display text-xl font-bold">{h}</h2>
          {ps.map((p, i) => <p key={i} className="mt-3 text-[15px] leading-relaxed text-fog">{p}</p>)}
        </section>
      ))}
      <p className="mt-10 border-t border-steel pt-6 text-sm text-fog">
        {lang === "es" ? "¿Preguntas? " : "Questions? "}
        {contact ? <a href={`mailto:${contact}`} className="font-semibold text-paper underline">{contact}</a> : (lang === "es" ? "Usa la opción Reportar dentro de la app." : "Use the Report option inside the app.")}
        {" · "}
        <Link href="/terms" className="underline">{lang === "es" ? "Términos" : "Terms"}</Link>{" · "}
        <Link href="/privacy" className="underline">{lang === "es" ? "Privacidad" : "Privacy"}</Link>{" · "}
        <Link href="/guidelines" className="underline">{lang === "es" ? "Reglas de la comunidad" : "Community guidelines"}</Link>
      </p>
    </article>
  );
}
