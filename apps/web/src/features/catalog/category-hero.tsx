'use client';

import type { CategoryPreview } from '@magenis/api-contract';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { type CSSProperties, useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { SoldRibbon } from './sold-ribbon';

const ROTATION_INTERVAL_MS = 6000;
const CATEGORIES_PER_VIEW = 6;
const FAN_FADE_OUT_MS = 160;

export function CategoryHero({
  categories,
  selected,
  title,
}: Readonly<{
  categories: (CategoryPreview & { href: string })[];
  selected: string;
  title: string;
}>) {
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
  const activeSlug = active?.slug;
  const [fanSlug, setFanSlug] = useState(activeSlug);
  const displayed =
    (allowMotion && categories.find((category) => category.slug === fanSlug)) || active;
  const fadingOut = displayed?.slug !== activeSlug;

  useEffect(() => {
    if (fanSlug === activeSlug) return;
    if (!allowMotion) {
      setFanSlug(activeSlug);
      return;
    }
    const swap = window.setTimeout(() => setFanSlug(activeSlug), FAN_FADE_OUT_MS);
    return () => window.clearTimeout(swap);
  }, [activeSlug, fanSlug, allowMotion]);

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

  if (!active || !displayed) return <h1>{title}</h1>;
  const rotating = allowMotion && !paused && !hovered && !focused;
  const page = Math.floor(activeIndex / CATEGORIES_PER_VIEW);
  const pageCount = Math.ceil(categories.length / CATEGORIES_PER_VIEW);
  const visible = categories.slice(page * CATEGORIES_PER_VIEW, (page + 1) * CATEGORIES_PER_VIEW);
  const interaction = {
    onPointerEnter: (event: React.PointerEvent) => setHovered(event.pointerType !== 'touch'),
    onPointerLeave: () => setHovered(false),
  };
  function changePage(direction: number) {
    const nextPage = (page + direction + pageCount) % pageCount;
    setPreview(categories[nextPage * CATEGORIES_PER_VIEW]!.slug);
  }
  return (
    <section
      className="category-hero"
      aria-label={t('exploreCategories')}
      onFocusCapture={(event) => setFocused(!event.target.closest('.hero-controls'))}
      onBlurCapture={(event) => setFocused(event.currentTarget.contains(event.relatedTarget))}
    >
      <div className="hero-intro">
        <h1>{title}</h1>
        <Link className="hero-filter" href={active.href} {...interaction}>
          {t('viewCategory', { name: active.name })} <span aria-hidden="true">↗</span>
        </Link>
      </div>
      <nav className="hero-categories" aria-label={t('exploreCategories')}>
        {(['left', 'right'] as const).map((side, parity) => {
          const items = visible.filter((_, index) => index % 2 === parity);
          return (
            <div className={'hero-arc hero-arc-' + side} key={side}>
              {items.map((category, index) => {
                const y = (index + 0.5) / items.length;
                const x = 82 * Math.sqrt(1 - (2 * y - 1) ** 2);
                return (
                  <Link
                    key={category.id}
                    href={category.href}
                    className="hero-category"
                    style={
                      {
                        '--circle-x': x + '%',
                        '--circle-y': y * 100 + '%',
                        '--category-order': visible.indexOf(category),
                      } as CSSProperties
                    }
                    data-preview={category.slug === active.slug}
                    aria-current={category.slug === selected ? 'page' : undefined}
                    onPointerEnter={(event) => {
                      interaction.onPointerEnter(event);
                      setPreview(category.slug);
                    }}
                    onPointerLeave={interaction.onPointerLeave}
                    onFocus={() => setPreview(category.slug)}
                  >
                    <span className="hero-category-photo">
                      <Image
                        src={category.products[0]!.image}
                        alt=""
                        width={144}
                        height={144}
                        sizes="(max-width:720px) 12vw, 8vw"
                      />
                      {category.slug === active.slug && categories.length > 1 && (
                        <svg
                          className="hero-progress"
                          viewBox="0 0 100 100"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <circle
                            cx="50"
                            cy="50"
                            r="50"
                            pathLength="100"
                            style={{
                              animationDuration: ROTATION_INTERVAL_MS + 'ms',
                              animationPlayState: rotating ? 'running' : 'paused',
                            }}
                            onAnimationEnd={() => {
                              const next = categories[(activeIndex + 1) % categories.length];
                              if (next) setPreview(next.slug);
                            }}
                          />
                        </svg>
                      )}
                    </span>
                    <span>{category.name}</span>
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="hero-showcase">
        <fieldset
          className="hero-fan"
          data-fading-out={fadingOut}
          style={{ '--fan-fade-out': FAN_FADE_OUT_MS + 'ms' } as CSSProperties}
          inert={fadingOut}
          aria-label={displayed.name}
          {...interaction}
        >
          {displayed.products.map((product, index) => (
            <Link
              key={product.slug}
              href={'/products/' + product.slug}
              className="hero-product"
              data-position={(['front', 'left', 'right'] as const)[index]}
            >
              <span className="hero-product-surface">
                <span className="hero-product-photo">
                  <Image
                    src={product.image}
                    alt=""
                    width={440}
                    height={500}
                    sizes="(max-width:720px) 43vw, 25vw"
                  />
                  {product.stock === 0 && <SoldRibbon />}
                </span>
                <span className="hero-product-name">{product.name}</span>
              </span>
            </Link>
          ))}
        </fieldset>
      </div>
      <div className="hero-controls">
        {pageCount > 1 && (
          <button type="button" aria-label={t('previousCategories')} onClick={() => changePage(-1)}>
            ‹
          </button>
        )}
        {allowMotion && categories.length > 1 && (
          <button
            type="button"
            aria-label={paused ? t('resumeRotation') : t('pauseRotation')}
            onClick={() => setPaused(!paused)}
          >
            <span aria-hidden="true">{paused ? '▶' : 'Ⅱ'}</span>
          </button>
        )}
        {pageCount > 1 && (
          <button type="button" aria-label={t('nextCategories')} onClick={() => changePage(1)}>
            ›
          </button>
        )}
      </div>
    </section>
  );
}
