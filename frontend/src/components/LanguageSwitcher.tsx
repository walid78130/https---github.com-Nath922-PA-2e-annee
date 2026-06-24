import { useI18n } from "../hooks/useI18n";

export default function LanguageSwitcher() {
  const { language, languages, loading, changeLanguage, t } = useI18n();

  return (
    <label className="language-switcher">
      <span>{t("language.label", "Langue")}</span>
      <select
        className="input"
        value={language}
        onChange={(event) => changeLanguage(event.target.value)}
        disabled={loading}
      >
        {languages.length ? (
          languages.map((item) => (
            <option key={item.code} value={item.code}>
              {item.nom}
            </option>
          ))
        ) : (
          <option value={language}>{loading ? t("language.loading", "Chargement...") : language}</option>
        )}
      </select>
    </label>
  );
}

