'use client';

import {
  API_ENDPOINTS,
  MAX_SALE_AMOUNT,
  type ManualSaleRequest,
  type ManualSaleResult,
  type ProductOrigins,
  priceSale,
  type SaleCustomer,
  type SaleDiscount,
} from '@magenis/api-contract';
import Button from '@mui/material/Button';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Feedback } from '@/components/feedback';
import { TableAction } from '@/components/record-dialog';
import { SaleTotals } from '@/components/sale-breakdown';
import { Link } from '@/i18n/navigation';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { money } from '@/lib/money';
import { AdminHeading } from './admin-ui';
import { CashierCatalog, type CashierProduct } from './cashier-catalog';
import { CashierCustomer } from './cashier-customer';
import { loadOriginChoices, type OriginChoice, StockAllocationDialog } from './stock-selection';

type DiscountMode = 'NONE' | 'PRODUCT' | 'SALE';
type DiscountDraft = { kind: SaleDiscount['kind']; amount: string };
type DraftLine = {
  product: CashierProduct;
  quantity: string;
  unitPrice: string;
  discount: DiscountDraft;
};

const emptyDiscount: DiscountDraft = { kind: 'FIXED', amount: '' };

function hundredths(input: string) {
  if (!/^\d+(?:[.,]\d{0,2})?$/.test(input)) return -1;
  const [whole, fraction = ''] = input.split(/[.,]/);
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return amount <= MAX_SALE_AMOUNT ? amount : -1;
}

function discountInput(draft: DiscountDraft): SaleDiscount | undefined {
  return draft.amount === '' ? undefined : { kind: draft.kind, value: hundredths(draft.amount) };
}

function validQuantity(line: DraftLine) {
  const quantity = Number(line.quantity);
  return Number.isInteger(quantity) && quantity > 0 && quantity <= line.product.stock;
}

function DiscountEditor({
  value,
  onChange,
  label,
  visibleLabel = label,
}: Readonly<{
  value: DiscountDraft;
  onChange: (value: DiscountDraft) => void;
  label: string;
  visibleLabel?: string;
}>) {
  const t = useTranslations('checkout');
  return (
    <div className="cashier-discount">
      <label>
        <span>{visibleLabel}</span>
        <input
          aria-label={label}
          inputMode="decimal"
          maxLength={12}
          value={value.amount}
          onChange={(event) => onChange({ ...value, amount: event.target.value })}
        />
      </label>
      <select
        aria-label={t('discountUnit', { label })}
        value={value.kind}
        onChange={(event) =>
          onChange({ ...value, kind: event.target.value as SaleDiscount['kind'] })
        }
      >
        <option value="FIXED">Bs</option>
        <option value="PERCENT">%</option>
      </select>
    </div>
  );
}

export function Cashier() {
  const t = useTranslations();
  const locale = useLocale();
  const compact = useMediaQuery('(max-width:1050px)', { noSsr: true });
  const [customer, setCustomer] = useState<SaleCustomer | null>(null);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [mode, setMode] = useState<DiscountMode>('NONE');
  const [saleDiscount, setSaleDiscount] = useState(emptyDiscount);
  const [choices, setChoices] = useState<OriginChoice[] | null>(null);
  const [attempt, setAttempt] = useState<ManualSaleRequest | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ManualSaleResult | null>(null);
  const [error, setError] = useState<unknown>();

  const items = lines.map((line) => ({
    originalPrice: line.product.originalPrice,
    productId: line.product.id,
    quantity: Number(line.quantity),
    unitPrice: hundredths(line.unitPrice),
    discount:
      mode === 'PRODUCT' && !line.product.originalPrice ? discountInput(line.discount) : undefined,
  }));
  const discount = mode === 'SALE' ? discountInput(saleDiscount) : undefined;
  const hasDiscount = Boolean(discount || items.some((line) => line.discount));
  const hasOffers = lines.some((line) => line.product.originalPrice);
  const incompatible = hasOffers && !!discount;
  const pricing = priceSale({ items, discount: hasOffers ? undefined : discount });
  const canSubmit = customer && pricing && lines.every(validQuantity) && !incompatible;
  const locked = !!attempt || submitting;
  const confirmLabel = attempt ? 'checkout.retryConfirm' : 'checkout.confirm';

  function add(product: CashierProduct) {
    setLines((previous) => {
      if (previous.some((line) => line.product.id === product.id)) {
        return previous.map((line) => {
          if (line.product.id !== product.id) return line;
          const count = Number(line.quantity) || 0;
          const quantity = count < product.stock ? String(count + 1) : line.quantity;
          return { ...line, product: { ...line.product, stock: product.stock }, quantity };
        });
      }
      return [
        ...previous,
        {
          product,
          quantity: '1',
          discount: emptyDiscount,
          unitPrice: (product.price / 100).toFixed(2).replace('.', locale === 'es' ? ',' : '.'),
        },
      ];
    });
  }

  function edit(
    id: string,
    changes: Partial<Pick<DraftLine, 'quantity' | 'unitPrice' | 'discount'>>,
  ) {
    setLines((previous) =>
      previous.map((line) => (line.product.id === id ? { ...line, ...changes } : line)),
    );
  }

  function clearDiscounts() {
    setLines((previous) => previous.map((line) => ({ ...line, discount: emptyDiscount })));
    setSaleDiscount(emptyDiscount);
    setMode('NONE');
  }

  async function prepare() {
    if (attempt) {
      await confirm();
      return;
    }
    setSubmitting(true);
    setError(undefined);
    try {
      const choices = await loadOriginChoices(
        lines.map(({ product, quantity }) => ({
          productId: product.id,
          name: product.name,
          quantity: Number(quantity),
        })),
      );
      if (choices.length) setChoices(choices);
      else await confirm();
    } catch (cause) {
      setError(cause);
    } finally {
      setSubmitting(false);
    }
  }

  async function confirm(selection: ProductOrigins[] = []) {
    const byProduct = new Map(selection.map(({ productId, origins }) => [productId, origins]));
    const body =
      attempt ??
      (canSubmit
        ? {
            requestId: crypto.randomUUID(),
            customerId: customer.id,
            items: items.map((item) => ({ ...item, origins: byProduct.get(item.productId) })),
            discount,
          }
        : null);
    if (!body) return;
    setChoices(null);
    setAttempt(body);
    setSubmitting(true);
    setError(undefined);
    try {
      setResult(await authenticated<ManualSaleResult>(API_ENDPOINTS.sales.create, { body }));
      setAttempt(null);
    } catch (cause) {
      setError(cause);
      if (cause instanceof ApiError && cause.status < 500) setAttempt(null);
    } finally {
      setSubmitting(false);
    }
  }

  const amounts =
    pricing?.amounts ?? (!lines.length ? { subtotal: 0, discountAmount: 0, total: 0 } : undefined);

  function restart() {
    setCustomer(null);
    setLines([]);
    setSaleDiscount(emptyDiscount);
    setMode('NONE');
    setResult(null);
  }

  return (
    <section
      className="admin-page cashier"
      aria-labelledby="cashier-title"
      data-current-sale={!result || undefined}
    >
      <AdminHeading
        title={t('panel.checkout')}
        headingId="cashier-title"
        action={
          !result && (
            <CashierCustomer customer={customer} onSelect={setCustomer} disabled={locked} />
          )
        }
      />
      {choices && (
        <StockAllocationDialog
          choices={choices}
          busy={submitting}
          cancel={() => setChoices(null)}
          submit={confirm}
        />
      )}
      {result ? (
        <section className="cashier-summary cashier-receipt" aria-labelledby="cashier-result">
          <h2 id="cashier-result">{t('checkout.recorded')}</h2>
          <p>{customer?.name}</p>
          <SaleTotals amounts={result} />
          <div className="actions">
            <Button variant="contained" onClick={restart}>
              {t('checkout.newSale')}
            </Button>
            <Button component={Link} href="/admin/sales">
              {t('checkout.viewSales')}
            </Button>
          </div>
        </section>
      ) : (
        <div className="cashier-grid">
          <section className="cashier-items" aria-label={t('checkout.items')}>
            <CashierCatalog onAdd={add} disabled={locked} />
            <div className="cashier-scroll">
              <fieldset className="cashier-fields" disabled={locked}>
                <table className="cashier-lines" data-discount={mode === 'PRODUCT' || undefined}>
                  <thead>
                    <tr>
                      <th scope="col">{t('adminUi.product')}</th>
                      <th scope="col">{t('cart.quantity')}</th>
                      <th scope="col">{t('checkout.unitPrice')}</th>
                      {mode === 'PRODUCT' && <th scope="col">{t('checkout.discount')}</th>}
                      <th scope="col">{t('checkout.total')}</th>
                      <th scope="col" aria-label={t('adminTable.actions')} />
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((line, index) => {
                      const { id, name, stock } = line.product;
                      const lineAmounts = pricing?.lines[index];
                      return (
                        <tr key={id}>
                          <th scope="row">
                            <strong>{name}</strong>
                            <small>{t('cart.stock', { count: stock })}</small>
                            {!validQuantity(line) && (
                              <p className="error">{t('checkout.invalidQuantity', { stock })}</p>
                            )}
                          </th>
                          <td>
                            <label>
                              <span>{t('cart.quantity')}</span>
                              <input
                                type="number"
                                min={1}
                                max={stock}
                                step={1}
                                value={line.quantity}
                                aria-label={t('checkout.quantityFor', { name })}
                                aria-invalid={!validQuantity(line)}
                                onChange={(event) => edit(id, { quantity: event.target.value })}
                              />
                            </label>
                          </td>
                          <td>
                            <label>
                              <span>{t('checkout.unitPrice')}</span>
                              <input
                                readOnly={!!line.product.originalPrice}
                                inputMode="decimal"
                                maxLength={12}
                                value={line.unitPrice}
                                aria-label={t('checkout.unitPriceFor', { name })}
                                aria-invalid={hundredths(line.unitPrice) < 0}
                                onChange={(event) => edit(id, { unitPrice: event.target.value })}
                              />
                            </label>
                            {line.product.originalPrice && (
                              <del>{money(line.product.originalPrice, locale)}</del>
                            )}
                          </td>
                          {mode === 'PRODUCT' && (
                            <td className="cashier-line-discount">
                              {line.product.originalPrice ? (
                                '—'
                              ) : (
                                <DiscountEditor
                                  label={t('checkout.lineDiscount', { name })}
                                  visibleLabel={t('checkout.discount')}
                                  value={line.discount}
                                  onChange={(value) => edit(id, { discount: value })}
                                />
                              )}
                            </td>
                          )}
                          <td className="cashier-line-total">
                            <strong>{lineAmounts ? money(lineAmounts.total, locale) : '—'}</strong>
                          </td>
                          <td>
                            <TableAction
                              icon="remove"
                              label={t('checkout.removeProduct', { name })}
                              onClick={() =>
                                setLines((previous) =>
                                  previous.filter((other) => other.product.id !== id),
                                )
                              }
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!lines.length && <p className="cashier-empty">{t('checkout.empty')}</p>}
              </fieldset>
            </div>
          </section>

          <aside className="cashier-summary" aria-labelledby="cashier-summary-title">
            <h2 id="cashier-summary-title">{t('checkout.summary')}</h2>
            <fieldset className="cashier-fields cashier-discount-mode" disabled={locked}>
              <label>
                {t('checkout.discountMode')}
                <select
                  value={mode}
                  disabled={hasDiscount}
                  onChange={(event) => setMode(event.target.value as DiscountMode)}
                >
                  <option value="NONE">{t('checkout.noDiscount')}</option>
                  <option value="PRODUCT">{t('checkout.perProduct')}</option>
                  <option value="SALE" disabled={hasOffers}>
                    {t('checkout.wholeSale')}
                  </option>
                </select>
              </label>
              {hasOffers && <p>{t('discounts.noStack')}</p>}
              {incompatible && (
                <p role="alert" className="error">
                  {t('discounts.clearSale')}
                </p>
              )}
              {mode === 'SALE' && !hasOffers && (
                <DiscountEditor
                  label={t('checkout.saleDiscount')}
                  value={saleDiscount}
                  onChange={setSaleDiscount}
                />
              )}
              {hasDiscount && (
                <Button onClick={clearDiscounts}>{t('checkout.clearDiscounts')}</Button>
              )}
            </fieldset>
            <SaleTotals showTotal={!compact} amounts={amounts} />
            {!!lines.length && !pricing && <p className="error">{t('errors.INVALID_SALE')}</p>}
            {!!error && <Feedback error={error} />}
            <div className="cashier-submit">
              {compact && (
                <div className="cashier-submit-total" aria-live="polite">
                  <span>{t('checkout.total')}</span>
                  <strong>{amounts ? money(amounts.total, locale) : '—'}</strong>
                </div>
              )}
              <Button
                variant="contained"
                fullWidth
                disabled={submitting || (!attempt && !canSubmit)}
                onClick={prepare}
              >
                {t(submitting ? 'checkout.confirming' : confirmLabel)}
              </Button>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
