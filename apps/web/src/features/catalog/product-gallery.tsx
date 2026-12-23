'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { type MouseEvent, useState } from 'react';
import { StoreIcon } from '@/components/store-icon';
import { SoldRibbon } from './sold-ribbon';

const directions = new Map<string, [number, number]>([
  ['ArrowLeft', [-10, 0]],
  ['ArrowRight', [10, 0]],
  ['ArrowUp', [0, -10]],
  ['ArrowDown', [0, 10]],
]);

function percent(value: number) {
  return Math.max(0, Math.min(100, value));
}

function focalPoint(event: MouseEvent<HTMLButtonElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  return {
    x: percent(((event.clientX - rect.left) / rect.width) * 100),
    y: percent(((event.clientY - rect.top) / rect.height) * 100),
  };
}

function DetailPhoto({ src, alt, sold }: Readonly<{ src: string; alt: string; sold?: boolean }>) {
  const t = useTranslations('catalog');
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const action = zoom ? 'zoomOut' : 'zoomIn';

  return (
    <button
      type="button"
      className="detail-photo"
      data-zoomed={!!zoom}
      aria-label={t(action)}
      onClick={(event) => {
        if (zoom) return setZoom(null);
        const onPhoto = event.detail > 0 && event.target instanceof HTMLImageElement;
        setZoom(onPhoto ? focalPoint(event) : { x: 50, y: 50 });
      }}
      onPointerMove={(event) => {
        if (zoom) setZoom(focalPoint(event));
      }}
      onKeyDown={(event) => {
        if (!zoom) return;
        if (event.key === 'Escape') return setZoom(null);
        const direction = directions.get(event.key);
        if (!direction) return;
        event.preventDefault();
        const [dx, dy] = direction;
        setZoom({ x: percent(zoom.x + dx), y: percent(zoom.y + dy) });
      }}
    >
      <Image
        src={src}
        alt={alt}
        width={700}
        height={875}
        sizes={
          zoom
            ? '(max-width:720px) 192vw, (max-width:1440px) 92vw, 1320px'
            : '(max-width:720px) 96vw, (max-width:1440px) 46vw, 660px'
        }
        loading="eager"
        draggable={false}
        style={
          zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%`, transform: 'scale(2)' } : undefined
        }
      />
      {sold && <SoldRibbon redundant />}
      <span className="gallery-zoom">
        <StoreIcon name={action} />
      </span>
    </button>
  );
}

export function ProductGallery({
  name,
  images,
  sold,
}: Readonly<{ name: string; images: string[]; sold?: boolean }>) {
  const t = useTranslations('catalog');
  const [selected, setSelected] = useState(0);
  const photoLabel = (index: number) =>
    t('galleryPhoto', { name, position: index + 1, total: images.length });

  return (
    <div className="detail-gallery">
      <DetailPhoto
        key={images[selected]}
        src={images[selected]!}
        alt={images.length > 1 ? photoLabel(selected) : name}
        sold={sold}
      />
      {images.length > 1 && (
        <div className="gallery-thumbnails">
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              aria-label={photoLabel(index)}
              aria-pressed={selected === index}
              onClick={() => setSelected(index)}
            >
              <Image src={image} alt="" width={64} height={80} sizes="64px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
