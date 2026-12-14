'use client';

import { API_ENDPOINTS, type CreateSaleCustomer, type SaleCustomer } from '@magenis/api-contract';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import { useTranslations } from 'next-intl';
import { type SubmitEvent, useState } from 'react';
import { Feedback } from '@/components/feedback';
import { StoreIcon } from '@/components/store-icon';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { AdminDialog } from './admin-ui';
import { CashierSearch } from './cashier-search';
import { formValue } from './purchase-dialog';

function NewCustomer({
  query,
  close,
  onSelect,
}: Readonly<{ query: string; close: () => void; onSelect: (customer: SaleCustomer) => void }>) {
  const t = useTranslations();
  const isPhone = /^[+\d\s().-]+$/.test(query);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [existing, setExisting] = useState<SaleCustomer | null>(null);
  const [error, setError] = useState<unknown>();

  async function create(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (existing) {
      onSelect(existing);
      return;
    }
    const form = new FormData(event.currentTarget);
    const body: CreateSaleCustomer = {
      phone: formValue(form, 'phone'),
      name: formValue(form, 'name', false),
      password: formValue(form, 'password', false),
    };
    setBusy(true);
    setError(undefined);
    try {
      const created = await authenticated<SaleCustomer>(API_ENDPOINTS.customers.create, {
        body,
      }).catch(async (cause: unknown) => {
        if (!(cause instanceof ApiError && cause.code === 'ALREADY_EXISTS')) throw cause;
        const { customer } = await authenticated<{ customer: SaleCustomer | null }>(
          API_ENDPOINTS.customers.lookup,
          { query: { phone: body.phone } },
        );
        if (!customer) throw cause;
        setExisting(customer);
        return null;
      });
      if (created) onSelect(created);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminDialog
      title={t('checkout.newCustomer')}
      action={t(existing ? 'checkout.useCustomer' : 'checkout.createCustomer')}
      submit={create}
      close={close}
      busy={busy}
    >
      {existing ? (
        <output>
          {t('checkout.existingCustomer', { name: existing.name, phone: existing.phone })}
        </output>
      ) : (
        <>
          <label>
            {t('auth.name')}
            <input
              name="name"
              defaultValue={isPhone ? '' : query}
              maxLength={100}
              required
              disabled={busy}
            />
          </label>
          <label>
            {t('auth.phone')}
            <input
              name="phone"
              type="tel"
              defaultValue={isPhone ? query : ''}
              maxLength={32}
              required
              disabled={busy}
            />
          </label>
          <div className="cashier-password">
            <label>
              {t('auth.password')}
              <input
                name="password"
                type={visible ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
                disabled={busy}
              />
            </label>
            <IconButton
              type="button"
              aria-label={t(visible ? 'checkout.hidePassword' : 'checkout.showPassword')}
              onClick={() => setVisible(!visible)}
            >
              <StoreIcon name={visible ? 'hide' : 'show'} />
            </IconButton>
          </div>
        </>
      )}
      {!!error && <Feedback error={error} />}
    </AdminDialog>
  );
}

export function CashierCustomer({
  customer,
  onSelect,
  disabled,
}: Readonly<{
  customer: SaleCustomer | null;
  onSelect: (customer: SaleCustomer | null) => void;
  disabled: boolean;
}>) {
  const t = useTranslations();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <section className="cashier-customer" aria-label={t('adminTable.customer')}>
      {customer ? (
        <>
          <div className="cashier-customer-selected">
            <strong>{customer.name}</strong>
            <span>{customer.phone}</span>
          </div>
          <Button disabled={disabled} onClick={() => onSelect(null)}>
            {t('checkout.changeCustomer')}
          </Button>
        </>
      ) : (
        <CashierSearch<SaleCustomer>
          endpoint={API_ENDPOINTS.customers.page}
          initialFilters={{ state: 'active' }}
          label={t('checkout.findCustomer')}
          empty={t('checkout.customerMissing')}
          disabled={disabled}
          toOption={({ id, name, detail }) => (detail ? { id, name, phone: detail } : undefined)}
          render={({ name, phone }) => (
            <>
              <strong>{name}</strong>
              <span>{phone}</span>
            </>
          )}
          onSelect={onSelect}
          onCreate={setDraft}
        />
      )}
      {draft !== null && (
        <NewCustomer
          query={draft}
          close={() => setDraft(null)}
          onSelect={(created) => {
            setDraft(null);
            onSelect(created);
          }}
        />
      )}
    </section>
  );
}
