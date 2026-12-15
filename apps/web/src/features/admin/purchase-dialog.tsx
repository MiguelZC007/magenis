'use client';

import { type ReactNode, type SubmitEvent, useState } from 'react';
import { Feedback } from '@/components/feedback';
import { AdminDialog } from './admin-ui';

export function bolivianToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz',
    dateStyle: 'short',
  }).format(new Date());
}

export function formValue(data: FormData, key: string, trim = true) {
  const value = data.get(key);
  if (typeof value !== 'string') return '';
  return trim ? value.trim() : value;
}

export function formMoney(data: FormData) {
  return Math.round(Number(formValue(data, 'amount')) * 100);
}

export function PurchaseDialog({
  title,
  action,
  close,
  submit,
  destructive,
  wide,
  disabled,
  children,
}: Readonly<{
  title: string;
  action: string;
  close: () => void;
  submit: (data: FormData) => Promise<unknown>;
  destructive?: boolean;
  wide?: boolean;
  disabled?: boolean;
  children: ReactNode;
}>) {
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
    <AdminDialog
      title={title}
      action={action}
      close={close}
      submit={save}
      busy={busy}
      destructive={destructive}
      wide={wide}
      disabled={disabled}
    >
      {children}
      {!!error && <Feedback error={error} />}
    </AdminDialog>
  );
}
