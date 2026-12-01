'use client';

import { API_ENDPOINTS, type CreateSaleCustomer, type SaleCustomer } from '@magenis/api-contract';
import Button from '@mui/material/Button';
import { useTranslations } from 'next-intl';
import { type SubmitEvent, useState } from 'react';
import { Feedback } from '@/components/feedback';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';

async function lookup(phone: string) {
  const result = await authenticated<{ customer: SaleCustomer | null }>(
    API_ENDPOINTS.customers.lookup,
    {
      query: { phone },
    },
  );
  return result.customer;
}

export function CashierCustomer({
  customer,
  onSelect,
}: Readonly<{
  customer: SaleCustomer | null;
  onSelect: (customer: SaleCustomer | null) => void;
}>) {
  const t = useTranslations();
  const [phone, setPhone] = useState('');
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();

  async function find(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMissing(false);
    setError(undefined);
    try {
      const found = await lookup(phone.trim());
      if (found) onSelect(found);
      else setMissing(true);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  async function create(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = form.get('name');
    const password = form.get('password');
    const body: CreateSaleCustomer = {
      phone: phone.trim(),
      name: typeof name === 'string' ? name : '',
      password: typeof password === 'string' ? password : '',
    };
    setBusy(true);
    setError(undefined);
    try {
      const created = await authenticated<SaleCustomer>(API_ENDPOINTS.customers.create, {
        body,
      }).catch(async (cause: unknown) => {
        if (cause instanceof ApiError && cause.code === 'ALREADY_EXISTS') {
          const existing = await lookup(body.phone);
          if (existing) return existing;
        }
        throw cause;
      });
      onSelect(created);
      setMissing(false);
    } catch (cause) {
      setError(cause);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="cashier-customer" aria-labelledby="cashier-customer-title">
      <h2 id="cashier-customer-title">{t('adminTable.customer')}</h2>
      {customer ? (
        <div className="cashier-customer-selected">
          <div>
            <strong>{customer.name}</strong> <span>{customer.phone}</span>
          </div>
          <Button onClick={() => onSelect(null)}>{t('checkout.changeCustomer')}</Button>
        </div>
      ) : (
        <>
          <form className="cashier-inline-form" onSubmit={find}>
            <label>
              {t('auth.phone')}
              <input
                type="tel"
                autoComplete="off"
                maxLength={32}
                required
                disabled={busy}
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  setMissing(false);
                  setError(undefined);
                }}
              />
            </label>
            <Button type="submit" variant="outlined" disabled={busy}>
              {t('checkout.findCustomer')}
            </Button>
          </form>
          {missing && (
            <>
              <p>
                <output>{t('checkout.customerMissing')}</output>
              </p>
              <form className="cashier-inline-form" onSubmit={create}>
                <label>
                  {t('auth.name')}
                  <input name="name" maxLength={100} required disabled={busy} />
                </label>
                <label>
                  {t('auth.password')}
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                    disabled={busy}
                  />
                </label>
                <Button type="submit" variant="outlined" disabled={busy}>
                  {t('checkout.createCustomer')}
                </Button>
              </form>
            </>
          )}
          {!!error && <Feedback error={error} />}
        </>
      )}
    </section>
  );
}
