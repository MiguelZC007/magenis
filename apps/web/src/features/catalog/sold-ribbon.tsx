import { useTranslations } from 'next-intl';

export function SoldRibbon({ redundant = false }: Readonly<{ redundant?: boolean }>) {
  const states = useTranslations('states');
  return (
    <span className="sold-overlay" aria-hidden={redundant}>
      <span className="sold-ribbon">{states('SOLD')}</span>
    </span>
  );
}
