'use client';

import { API_ENDPOINTS, API_PREFIX } from '@magenis/api-contract';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { authenticated } from '@/lib/api/session';

const mediaPrefix = API_PREFIX + API_ENDPOINTS.catalog.media.image.path.replace(':key', '');

type PhotoProps = Readonly<{ src: string; alt: string; thumbnail?: boolean }>;

export function AdminPhoto({ src, alt, thumbnail = false }: PhotoProps) {
  const edge = thumbnail ? 28 : 360;
  if (!src.startsWith(mediaPrefix)) {
    return (
      <Image
        src={src}
        alt={alt}
        width={edge}
        height={thumbnail ? edge : 450}
        unoptimized={src.startsWith('blob:')}
      />
    );
  }
  return <PrivatePhoto key={src} src={src} alt={alt} thumbnail={thumbnail} />;
}

// Next's public image optimizer cannot forward the administrator's bearer token.
function PrivatePhoto({ src, alt, thumbnail }: PhotoProps) {
  const target = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        authenticated<Blob>(API_ENDPOINTS.catalog.media.preview, {
          params: { key: src.slice(mediaPrefix.length) },
          query: { size: thumbnail ? 'thumb' : 'preview' },
          responseType: 'blob',
          signal: controller.signal,
        })
          .then((blob) => {
            if (controller.signal.aborted) return;
            objectUrl = URL.createObjectURL(blob);
            setUrl(objectUrl);
          })
          .catch(() => {
            if (!controller.signal.aborted) setFailed(true);
          });
      },
      { rootMargin: '160px' },
    );
    observer.observe(target.current!);
    return () => {
      observer.disconnect();
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src, thumbnail]);
  return (
    <span className="private-photo" ref={target}>
      {url ? (
        <Image
          src={url}
          alt={alt}
          width={thumbnail ? 28 : 360}
          height={thumbnail ? 28 : 450}
          unoptimized
        />
      ) : (
        failed && (
          <span role="img" aria-label={alt}>
            —
          </span>
        )
      )}
    </span>
  );
}
