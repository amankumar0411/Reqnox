import type { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ eyebrow, title, subtitle, actions }: PageHeaderProps) {
  return (
    <section className="flex flex-wrap items-end justify-between gap-gutter-md border-b border-outline pb-gutter-lg">
      <div>
        <span className="font-mono text-mono-sm text-crimson-scarlet uppercase">{eyebrow}</span>
        <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">{title}</h1>
        {subtitle && <p className="font-body text-body-md text-muted-taupe">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-gutter-sm">{actions}</div>}
    </section>
  );
}
