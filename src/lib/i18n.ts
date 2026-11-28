/**
 * Spanish / English. Source strings are written in English and looked up in the
 * Spanish dictionary. Plain functions, so they work in server and client code;
 * the client provider (i18n-provider.tsx) sets the language and remounts the app.
 */
import { ES } from "./i18n-es";

export type Lang = "en" | "es";
let current: Lang = "en";

export function setCurrentLang(l: Lang) {
  current = l;
}

export function currentLang(): Lang {
  return current;
}

/** Translate an English source string, filling {placeholders} from `vars`. */
export function tr(s: string, vars?: Record<string, string | number>): string {
  let out = current === "es" ? (ES[s] ?? s) : s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}
