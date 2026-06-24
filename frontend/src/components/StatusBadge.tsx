import { formatStatusLabel } from "../lib/format";

export default function StatusBadge({ value }: { value?: string | null }) {
  const safeValue = value || "";

  let tone = "neutral";

  if (safeValue === "lue" || safeValue === "actif") {
    tone = "success";
  } else if (safeValue === "non_lue" || safeValue === "inactif") {
    tone = "danger";
  } else if (
    safeValue.includes("valide") ||
    safeValue.includes("publie") ||
    safeValue.includes("inscrit") ||
    safeValue.includes("recupere")
  ) {
    tone = "success";
  } else if (
    safeValue.includes("attente") ||
    safeValue.includes("cours") ||
    safeValue.includes("liste")
  ) {
    tone = "warning";
  } else if (
    safeValue.includes("refuse") ||
    safeValue.includes("annule") ||
    safeValue.includes("cloture")
  ) {
    tone = "danger";
  }

  return (
    <span className={`status-badge status-badge--${tone}`}>
      {formatStatusLabel(value)}
    </span>
  );
}
