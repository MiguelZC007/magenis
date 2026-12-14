'use client';

import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { type ReactNode, useId, useState } from 'react';
import { StoreIcon } from './store-icon';

const paths = {
  assign: 'M3 3h9l10 10-9 9L3 12z M7 7h.5 M10 13h6 M13 10v6',
  remove: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  pause: 'M8 5v14M16 5v14',
  resume: 'M6 4v16l13-8z',
  view: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  edit: 'm4 16 12-12a2.83 2.83 0 0 1 4 4L8 20l-5 1z M14 6l4 4',
  adjust: 'M3 7h18M3 17h18M8 4v6M16 14v6',
  approve: 'm4 12 5 5L20 6',
  reject: 'M6 6l12 12M18 6 6 18',
  void: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z M6 6l12 12',
  unlink:
    'M13 6l2-2a3.54 3.54 0 0 1 5 5l-3 3a3.54 3.54 0 0 1-5 0M11 18l-2 2a3.54 3.54 0 0 1-5-5l3-3a3.54 3.54 0 0 1 5 0M8 3v3H5M16 21v-3h3',
  previous: 'm15 5-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  close: 'M6 6l12 12M18 6 6 18',
};

export function TableAction({
  icon,
  label,
  onClick,
  disabled,
  controls,
}: Readonly<{
  icon: keyof typeof paths;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  controls?: string;
}>) {
  const button = (
    <IconButton
      type="button"
      className="table-action"
      data-icon={icon}
      aria-label={label}
      aria-haspopup={icon === 'view' ? 'dialog' : undefined}
      aria-controls={controls}
      disabled={disabled}
      onClick={onClick}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={paths[icon]} />
      </svg>
    </IconButton>
  );
  return (
    <Tooltip title={label} arrow disableInteractive>
      {disabled ? <span>{button}</span> : button}
    </Tooltip>
  );
}

export function DetailFields({ fields }: Readonly<{ fields: [string, ReactNode][] }>) {
  return (
    <dl className="record-fields">
      {fields.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ViewDetails({
  title,
  children,
  receipt = false,
  triggerLabel,
}: Readonly<{ title: string; children: ReactNode; receipt?: boolean; triggerLabel?: string }>) {
  const [open, setOpen] = useState(false);
  const t = useTranslations('adminUi');
  const id = useId();
  const close = () => setOpen(false);
  return (
    <>
      {triggerLabel ? (
        <Button
          className="order-details"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          endIcon={<StoreIcon name="next" />}
        >
          {triggerLabel}
        </Button>
      ) : (
        <TableAction icon="view" label={t('showMore')} onClick={() => setOpen(true)} />
      )}
      {open && (
        <Dialog
          open
          onClose={close}
          fullWidth
          maxWidth="sm"
          className={receipt ? 'receipt-dialog' : 'admin-dialog record-dialog'}
          aria-labelledby={id}
        >
          <header className={receipt ? 'receipt-actions' : 'record-heading'}>
            {receipt ? (
              <>
                <span id={id} hidden>
                  {title}
                </span>
                <TableAction icon="print" label={t('print')} onClick={() => window.print()} />
                <Image
                  src="/brand/logo-circle.webp"
                  alt=""
                  width={72}
                  height={72}
                  loading="eager"
                />
              </>
            ) : (
              <DialogTitle id={id}>{title}</DialogTitle>
            )}
            <TableAction icon="close" label={t('close')} onClick={close} />
          </header>
          <DialogContent className={receipt ? 'receipt-body' : 'record-body'}>
            {children}
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
