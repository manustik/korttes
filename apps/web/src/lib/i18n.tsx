import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { DICTS, type Lang, STORAGE_KEY, setCurrentLang } from './i18n-core';

/**
 * React layer for the CA/ES i18n: the Provider and the `useI18n` hook. The
 * dictionaries and hook-free helpers (tx/currentLocale) live in `i18n-core.ts`,
 * so this file only exports a component and a hook — which keeps React Fast
 * Refresh happy (no full page reload when an i18n key changes).
 */

export type { Lang } from './i18n-core';

type I18nCtx = { lang: Lang; setLang: (l: Lang) => void; t: (key: string) => string };
const Ctx = createContext<I18nCtx>({ lang: 'es', setLang: () => {}, t: (k) => k });

export function I18nProvider({ children }: { children: ReactNode }) {
  // Spanish-first: ES is the default UI language; Catalan is the opt-in toggle.
  const [lang, setLangState] = useState<Lang>('es');

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'es' || saved === 'ca') {
      setCurrentLang(saved);
      setLangState(saved);
      document.documentElement.lang = saved;
    }
  }, []);

  const setLang = useCallback((l: Lang) => {
    setCurrentLang(l);
    setLangState(l);
    window.localStorage.setItem(STORAGE_KEY, l);
    document.documentElement.lang = l;
  }, []);

  const t = useCallback((key: string) => DICTS[lang][key] ?? key, [lang]);

  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nCtx {
  return useContext(Ctx);
}
