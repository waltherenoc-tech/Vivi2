"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { setCurrentLang, type Lang } from "./i18n";

const KEY = "vivi2.lang";
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "es" || saved === "en") return saved;
  } catch {}
  return navigator.language?.toLowerCase().startsWith("es") ? "es" : "en";
}

/** Picks the saved or device language and remounts the app when it changes. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    const l = detect();
    setCurrentLang(l);
    document.documentElement.lang = l;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the language is only known in the browser
    if (l !== "en") setLangState(l);
  }, []);
  const setLang = (l: Lang) => {
    setCurrentLang(l);
    document.documentElement.lang = l;
    try {
      localStorage.setItem(KEY, l);
    } catch {}
    setLangState(l);
  };
  return (
    <Ctx.Provider value={{ lang, setLang }}>
      <div key={lang} className="contents">{children}</div>
    </Ctx.Provider>
  );
}

export function useLang() {
  return useContext(Ctx);
}
