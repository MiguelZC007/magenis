'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import type { CategoryPreview } from '@magenis/api-contract';
import { Link } from '@/i18n/navigation';

const ROTATION_INTERVAL_MS = 6000;

export function CategoryHero({
  categories,
  selected,
  title,
}: {
  categories: (CategoryPreview & { href: string })[];
  selected: string;
  title: string;
}) {
  const t = useTranslations('catalog');
  const [preview, setPreview] = useState(selected);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [allowMotion, setAllowMotion] = useState(false);
  const activeIndex = Math.max(
    0,
    categories.findIndex((category) => category.slug === preview),
  );
  const active = categories[activeIndex];

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAllowMotion(!motion.matches && !document.hidden);
    update();
    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      motion.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (!allowMotion || paused || hovered || focused || categories.length < 2) return;
    const next = categories[(activeIndex + 1) % categories.length];
    if (!next) return;
    const timer = window.setTimeout(() => setPreview(next.slug), ROTATION_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [activeIndex, categories, allowMotion, paused, hovered, focused]);

  if (!active) return <h1>{title}</h1>;
  return (
    <section
      className="category-hero"
      aria-label={t('exploreCategories')}
      onPointerEnter={(event) => setHovered(event.pointerType !== 'touch')}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => setFocused(event.currentTarget.contains(event.relatedTarget))}
    >
      <div className="hero-intro">
        <h1>{title}</h1>
        <nav className="hero-categories" aria-label={t('exploreCategories')}>
          {categories.map((category) => (
            <Link
              key={category.id}
              href={category.href}
              className="hero-category"
              data-preview={category.slug === active.slug}
              aria-current={category.slug === selected ? 'page' : undefined}
              onPointerEnter={() => setPreview(category.slug)}
              onFocus={() => setPreview(category.slug)}
            >
              <Image src={category.products[0]!.image} alt="" width={54} height={54} />
              <span>{category.name}</span>
            </Link>
          ))}
        </nav>
        {allowMotion && categories.length > 1 && (
          <button
            className="hero-playback"
            type="button"
            aria-label={paused ? t('resumeRotation') : t('pauseRotation')}
            onClick={() => setPaused(!paused)}
          >
            <span aria-hidden="true">{paused ? '▶' : 'Ⅱ'}</span>
          </button>
        )}
      </div>
      <div className="hero-showcase">
        <div key={active.slug} className="hero-fan" aria-label={active.name} role="group">
          {active.products.map((product) => (
            <Link key={product.slug} href={'/products/' + product.slug} className="hero-product">
              <Image
                src={product.image}
                alt=""
                width={230}
                height={270}
                sizes="(max-width:720px) 26vw, 16vw"
              />
              <span>{product.name}</span>
            </Link>
          ))}
        </div>
        <Link className="hero-filter" href={active.href}>
          {t('viewCategory', { name: active.name })} <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </section>
  );
}
