'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { SoldRibbon } from './sold-ribbon';

type Props = Readonly<{
  name: string;
  href: string;
  images: string[];
  sizes: string;
  eager: boolean;
  sold?: boolean;
  offer?: string;
  children: ReactNode;
}>;

export function ProductCard({ name, href, images, sizes, eager, sold, offer, children }: Props) {
  const t = useTranslations('catalog');
  const [current, setCurrent] = useState(0);
  const [next, setNext] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState<number[]>([]);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [canAnimate, setCanAnimate] = useState(false);
  const multiple = images.length - failed.length > 1;

  useEffect(() => {
    if (!multiple) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setCanAnimate(!motion.matches && !document.hidden);
    update();
    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      motion.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [multiple]);

  function advance(direction: 1 | -1) {
    if (!multiple || next !== null) return;
    let target = current;
    do {
      target = (target + direction + images.length) % images.length;
    } while (failed.includes(target));
    setLoaded(false);
    setNext(target);
  }
  function finish(index: number) {
    setCurrent(index);
    setNext(null);
    setLoaded(false);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: finish only calls stable state setters.
  useEffect(() => {
    if (loaded && !canAnimate && next !== null) finish(next);
  }, [loaded, canAnimate, next]);

  return (
    <article
      className="product"
      onPointerEnter={(event) => setHovered(event.pointerType !== 'touch')}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => setFocused(event.currentTarget.contains(event.relatedTarget))}
    >
      <div className="product-media">
        <Link href={href} aria-label={name} tabIndex={-1}>
          {(next === null ? [current] : [current, next]).map((index) => {
            const incoming = index === next;
            const incomingClass = loaded ? 'photo-incoming photo-loaded' : 'photo-incoming';
            return (
              <Image
                key={index}
                src={images[index]!}
                alt={incoming ? '' : name}
                width={600}
                height={750}
                sizes={sizes}
                loading={incoming || eager ? 'eager' : 'lazy'}
                className={incoming ? incomingClass : undefined}
                onLoad={incoming ? () => setLoaded(true) : undefined}
                onError={
                  incoming
                    ? () => {
                        setFailed((errors) => [...errors, index]);
                        setNext(null);
                        setLoaded(false);
                      }
                    : undefined
                }
                onAnimationEnd={incoming ? () => finish(index) : undefined}
              />
            );
          })}
        </Link>
        {sold && <SoldRibbon redundant />}
        {offer && <span className="offer-tag">−{offer}</span>}
        {multiple && (
          <>
            <button
              className="photo-control photo-prev"
              type="button"
              aria-label={t('previousPhoto', { name })}
              aria-disabled={next !== null}
              onClick={() => advance(-1)}
            >
              ‹
            </button>
            <button
              className="photo-control photo-next"
              type="button"
              aria-label={t('nextPhoto', { name })}
              aria-disabled={next !== null}
              onClick={() => advance(1)}
            >
              ›
            </button>
            {canAnimate && hovered && next === null && (
              <span key={current} className="photo-progress" aria-hidden="true">
                <span
                  style={{ animationPlayState: focused ? 'paused' : 'running' }}
                  onAnimationEnd={() => advance(1)}
                />
              </span>
            )}
          </>
        )}
      </div>
      {children}
    </article>
  );
}
