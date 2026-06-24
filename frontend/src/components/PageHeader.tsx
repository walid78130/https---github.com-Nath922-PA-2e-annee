import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description: string;
  actions?: ReactNode;
}

export default function PageHeader({
  title,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <div className="page-header">
      <div>
        <p className="page-header__eyebrow">UpcycleConnect</p>
        <h2>{title}</h2>
        <p className="page-header__description">{description}</p>
      </div>

      {actions ? <div className="page-actions">{actions}</div> : null}
    </div>
  );
}
