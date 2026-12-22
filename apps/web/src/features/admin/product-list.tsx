'use client';

import { type AdminRow, API_ENDPOINTS } from '@magenis/api-contract';
import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import Tooltip from '@mui/material/Tooltip';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Feedback } from '@/components/feedback';
import { TableAction } from '@/components/record-dialog';
import { authenticated } from '@/lib/api/session';
import { AdminPhoto } from './admin-photo';

export function ProductPhotos({ row, open }: Readonly<{ row: AdminRow; open: () => void }>) {
  const t = useTranslations('productForm');
  const photos = row.image ? [row.image, ...(row.additionalImages ?? [])] : [];
  if (!photos.length) return <>—</>;
  const label = t('viewPhotos', { name: row.name, count: photos.length });
  return (
    <Tooltip title={photos.length > 3 ? t('morePhotos', { count: photos.length - 3 }) : label}>
      <button
        type="button"
        className="product-thumbnails"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={open}
      >
        {photos.slice(0, 3).map((src) => (
          <AdminPhoto key={src} src={src} thumbnail alt="" />
        ))}
        {photos.length > 3 && (
          <span className="more-photos" aria-hidden="true">
            +
          </span>
        )}
      </button>
    </Tooltip>
  );
}

export function usePublication(refresh: () => void) {
  const t = useTranslations('productForm');
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<AdminRow>();
  const [error, setError] = useState<unknown>();
  async function change(row: AdminRow, restore = false) {
    const active = restore ? !!row.active : !row.active;
    setBusy(true);
    setError(undefined);
    setUndo(undefined);
    try {
      await authenticated(API_ENDPOINTS.catalog.products.publication, {
        params: { productId: row.id },
        body: { active },
      });
      if (!restore) setUndo(row);
      refresh();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }
  return {
    action: (row: AdminRow) => (
      <TableAction
        icon={row.active ? 'hide' : 'publish'}
        label={t(row.active ? 'hide' : 'publish', { name: row.name })}
        disabled={busy}
        onClick={() => change(row)}
      />
    ),
    feedback: (
      <>
        {!!error && <Feedback error={error} />}
        {undo && (
          <Snackbar
            open
            autoHideDuration={7000}
            onClose={(_, reason) => {
              if (reason !== 'clickaway') setUndo(undefined);
            }}
            message={t(undo.active ? 'hiddenNotice' : 'publishedNotice', { name: undo.name })}
            action={
              <Button color="inherit" onClick={() => change(undo, true)}>
                {t('undo')}
              </Button>
            }
          />
        )}
      </>
    ),
  };
}
