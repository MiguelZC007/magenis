'use client';

import { API_ENDPOINTS } from '@magenis/api-contract';
import Button from '@mui/material/Button';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { StoreIcon } from '@/components/store-icon';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { AdminPhoto } from './admin-photo';

export type Photo = { id: string; source: string | File };
const formats = ['image/jpeg', 'image/png', 'image/webp'];
type Upload = { path?: string; status: 'uploading' | 'uploaded' | 'invalid' | 'failed' };

export function useUploads() {
  const [uploads, setUploads] = useState(new Map<File, Upload>());
  function update(file: File, upload: Upload) {
    setUploads((current) => new Map(current).set(file, upload));
  }
  async function uploadPhoto({ source }: Photo) {
    if (typeof source === 'string') return source;
    const existing = uploads.get(source)?.path;
    if (existing) return existing;

    update(source, { status: 'uploading' });
    const body = new FormData();
    body.append('image', source);
    try {
      const { image } = await authenticated<{ image: string }>(API_ENDPOINTS.catalog.media.upload, {
        body,
      });
      update(source, { status: 'uploaded', path: image });
      return image;
    } catch (error) {
      update(source, {
        status: error instanceof ApiError && error.code === 'INVALID_IMAGE' ? 'invalid' : 'failed',
      });
      throw error;
    }
  }
  async function uploadPhotos(photos: Photo[]) {
    // Process one original at a time and keep the first photo as the cover.
    const [image, ...additionalImages] = await Array.fromAsync(photos, uploadPhoto);
    return { image, additionalImages };
  }
  return { uploads, uploadPhotos };
}

export function PhotoPreview({ source, alt }: Readonly<{ source: string | File; alt: string }>) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (typeof source === 'string') return;
    const local = URL.createObjectURL(source);
    setUrl(local);
    return () => URL.revokeObjectURL(local);
  }, [source]);
  const src = typeof source === 'string' ? source : url;
  return src ? <AdminPhoto src={src} alt={alt} /> : null;
}

export function ProductGallery({
  photos,
  change,
  uploads,
  missing,
}: Readonly<{
  photos: Photo[];
  change: (next: Photo[]) => void;
  uploads: Map<File, Upload>;
  missing: boolean;
}>) {
  const t = useTranslations('productForm');
  const [invalid, setInvalid] = useState<string[]>([]);
  const dragged = useRef<number | null>(null);
  const [over, setOver] = useState<number>();
  function choose(files: FileList | null, index?: number) {
    const selected = Array.from(files ?? []);
    const valid = selected.filter((file) => formats.includes(file.type) && file.size > 0);
    setInvalid(selected.filter((file) => !valid.includes(file)).map((file) => file.name));
    if (!valid.length) return;
    const next = [...photos];
    next.splice(
      index ?? next.length,
      index === undefined ? 0 : 1,
      ...valid.map((source) => ({ id: crypto.randomUUID(), source })),
    );
    change(next);
  }
  function move(from: number, to: number) {
    if (from === to) return;
    const next = [...photos];
    next.splice(to, 0, ...next.splice(from, 1));
    change(next);
  }
  function picker(index?: number) {
    const label = index === undefined ? t('addPhotos') : t('replace', { number: index + 1 });
    return (
      <Button
        component="label"
        variant={index === undefined ? 'outlined' : 'text'}
        size="small"
        aria-label={label}
      >
        {index === undefined ? (
          <>
            <StoreIcon name="increase" />
            {label}
          </>
        ) : (
          t('replaceShort')
        )}
        <input
          hidden
          type="file"
          aria-label={label}
          multiple={index === undefined}
          accept={formats.join(',')}
          onChange={(event) => {
            choose(event.target.files, index);
            event.target.value = '';
          }}
        />
      </Button>
    );
  }
  return (
    <section className="product-gallery">
      <div className="admin-section-heading">
        <h2>{t('photos')}</h2>
        {picker()}
      </div>
      <p className="product-hint">{t('photoHint')}</p>
      {missing && (
        <p className="error" role="alert">
          {t('missingPhoto')}
        </p>
      )}
      {invalid.map((name) => (
        <p className="error" role="alert" key={name}>
          {name} · {t('invalid')}
        </p>
      ))}
      {photos.length > 0 && (
        <ol>
          {photos.map(({ source, id }, index) => {
            const number = index + 1;
            const state = typeof source === 'string' ? undefined : uploads.get(source)?.status;
            return (
              <li
                key={id}
                draggable
                data-over={over === index}
                onDragStart={(event) => {
                  dragged.current = index;
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', id);
                }}
                onDragOver={(event) => {
                  if (dragged.current !== null) {
                    event.preventDefault();
                    setOver(index);
                  }
                }}
                onDragEnd={() => {
                  dragged.current = null;
                  setOver(undefined);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragged.current !== null) move(dragged.current, index);
                  setOver(undefined);
                  dragged.current = null;
                }}
              >
                <div className="product-photo">
                  <PhotoPreview
                    source={source}
                    alt={index === 0 ? t('cover') : t('photo', { number })}
                  />
                  <button
                    type="button"
                    className="product-photo-remove"
                    aria-label={t('remove', { number })}
                    onClick={() => change(photos.filter((photo) => photo.id !== id))}
                  >
                    <StoreIcon name="remove" />
                  </button>
                </div>
                {index === 0 ? (
                  <strong>{t('cover')}</strong>
                ) : (
                  <Button
                    size="small"
                    aria-label={t('selectCover', { number })}
                    onClick={() => move(index, 0)}
                  >
                    {t('makeCover')}
                  </Button>
                )}
                <div className="product-photo-controls">
                  <button
                    type="button"
                    aria-label={t('earlier', { number })}
                    disabled={!index}
                    onClick={() => move(index, index - 1)}
                  >
                    <StoreIcon name="back" />
                  </button>
                  {picker(index)}
                  <button
                    type="button"
                    aria-label={t('later', { number })}
                    disabled={index === photos.length - 1}
                    onClick={() => move(index, index + 1)}
                  >
                    <StoreIcon name="next" />
                  </button>
                </div>
                {state && (
                  <output className={state === 'invalid' || state === 'failed' ? 'error' : ''}>
                    {t(state)}
                  </output>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
