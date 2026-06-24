import type { ReactNode } from "react";
import { createContext, useCallback, useEffect, useMemo, useState } from "react";

import { i18nApi } from "../services/api";
import type { Langue } from "../types/api";

interface I18nContextValue {
  language: string;
  languages: Langue[];
  loading: boolean;
  changeLanguage: (code: string) => Promise<void>;
  t: (key: string, fallback: string) => string;
}

const STORAGE_KEY = "upcycleconnect.language";

export const I18nContext = createContext<I18nContextValue | null>(null);

function getInitialLanguage() {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored) {
    return stored;
  }

  const browserLanguage = window.navigator.language?.slice(0, 2).toLowerCase();
  return browserLanguage || "fr";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(getInitialLanguage);
  const [languages, setLanguages] = useState<Langue[]>([]);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const loadDictionary = useCallback(async (code: string) => {
    const response = await i18nApi.getDictionary(code);
    setTranslations(response.translations || {});
    setLanguage(response.code || code);
    window.localStorage.setItem(STORAGE_KEY, response.code || code);
    document.documentElement.lang = response.code || code;
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      setLoading(true);
      try {
        const availableLanguages = await i18nApi.listLanguages();
        if (!active) {
          return;
        }

        setLanguages(availableLanguages);
        const hasRequestedLanguage = availableLanguages.some((item) => item.code === language);
        const fallbackLanguage = availableLanguages.find((item) => item.code === "fr")?.code;
        const nextLanguage = hasRequestedLanguage ? language : fallbackLanguage || availableLanguages[0]?.code || "fr";
        await loadDictionary(nextLanguage);
      } catch {
        if (active) {
          setLanguages([{ id: 1, code: "fr", nom: "Français", actif: true }]);
          setTranslations({});
          setLanguage("fr");
          document.documentElement.lang = "fr";
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    bootstrap();

    return () => {
      active = false;
    };
  }, []);

  async function changeLanguage(code: string) {
    const nextCode = code.trim().toLowerCase();
    if (!nextCode || nextCode === language) {
      return;
    }

    setLoading(true);
    try {
      await loadDictionary(nextCode);
      try {
        await i18nApi.updateUserLanguage(nextCode);
      } catch {
        // La langue reste stockee localement si l'utilisateur n'est pas connecte.
      }
    } finally {
      setLoading(false);
    }
  }

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      languages,
      loading,
      changeLanguage,
      t: (key, fallback) => translations[key] || fallback,
    }),
    [language, languages, loading, translations],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
