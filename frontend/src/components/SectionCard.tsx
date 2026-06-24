import type { ReactNode } from "react";

interface SectionCardProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

export default function SectionCard({
  title,
  subtitle,
  actions,
  className,
  children,
}: SectionCardProps) {
  return (
    <section className={className ? `section-card ${className}` : "section-card"}>
      <div className="section-card__head">
        <div>
          <h3 className="section-card__title">{title}</h3>
          {subtitle ? (
            <p className="section-card__subtitle">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div>{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
