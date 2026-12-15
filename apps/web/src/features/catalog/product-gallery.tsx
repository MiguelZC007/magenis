'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { SoldRibbon } from './sold-ribbon';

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
      <div className="detail-photo">
        <Image
          src={images[selected]!}
          alt={images.length > 1 ? photoLabel(selected) : name}
          width={700}
          height={875}
          sizes="(max-width:720px) 96vw, (max-width:1440px) 46vw, 660px"
          loading="eager"
        />
        {sold && <SoldRibbon redundant />}
      </div>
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
