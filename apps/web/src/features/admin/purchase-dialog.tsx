'use client';

import { useState, type ReactNode, type SubmitEvent } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import { useTranslations } from 'next-intl';
import { Feedback } from '@/components/feedback';

export function bolivianToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz',
    dateStyle: 'short',
  }).format(new Date());
}

export function formValue(data: FormData, key: string) {
  return String(data.get(key) ?? '').trim();
}

export function formMoney(data: FormData) {
  return Math.round(Number(formValue(data, 'amount')) * 100);
}

export function PurchaseDialog({
  title,
  action,
  close,
  submit,
  children,
}: Readonly<{
  title: string;
  action: string;
  close: () => void;
  submit: (data: FormData) => Promise<unknown>;
  children: ReactNode;
}>) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await submit(new FormData(event.currentTarget));
      close();
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      onClose={busy ? undefined : close}
      aria-labelledby="purchase-dialog"
    >
      <DialogTitle id="purchase-dialog">{title}</DialogTitle>
      <DialogContent>
        <form className="form" onSubmit={save} aria-busy={busy}>
          {children}
          {!!error && <Feedback error={error} />}
          <div className="actions">
            <Button disabled={busy} onClick={close}>
              {t('editor.close')}
            </Button>
            <Button disabled={busy} type="submit" variant="contained">
              {action}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
