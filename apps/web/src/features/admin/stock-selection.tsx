'use client';

import {
  API_ENDPOINTS,
  type AvailableOrigin,
  type ProductOrigins,
  type StockOrigin,
} from '@magenis/api-contract';
import { useTranslations } from 'next-intl';
import { type SubmitEvent, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { AdminDialog } from './admin-ui';

type StockLine = { productId: string; name: string; quantity: number };
export type OriginChoice = StockLine & { sources: AvailableOrigin[] };
export type OriginCounts = Record<string, string>;

const originKey = (id: string | null) => id ?? '';

export function requiresOrigin(sources: AvailableOrigin[], count: number) {
  const available = sources.filter((source) => source.quantity > 0);
  return (
    available.length > 1 && count < available.reduce((sum, source) => sum + source.quantity, 0)
  );
}

function getOrigins(productId: string, signal?: AbortSignal) {
  return authenticated<AvailableOrigin[]>(API_ENDPOINTS.inventory.sources, {
    params: { productId },
    signal,
  });
}

export function useProductOrigins(productId?: string) {
  const [result, setResult] = useState<{
    productId: string;
    sources?: AvailableOrigin[];
    error?: unknown;
  }>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!productId) return;
    const controller = new AbortController();
    getOrigins(productId, controller.signal)
      .then((sources) => {
        if (!controller.signal.aborted) setResult({ productId, sources });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ productId, error });
      });
    return () => controller.abort();
  }, [productId, revision]);
  return {
    ...(result && result.productId === productId ? result : {}),
    reload() {
      setResult(undefined);
      setRevision((current) => current + 1);
    },
  };
}

export async function loadOriginChoices(lines: StockLine[]) {
  const rows = await Promise.all(
    lines.map(async (line) => ({
      ...line,
      sources: (await getOrigins(line.productId)).filter((source) => source.quantity > 0),
    })),
  );
  if (
    rows.some((row) => row.quantity > row.sources.reduce((sum, source) => sum + source.quantity, 0))
  )
    throw new ApiError('INSUFFICIENT_STOCK', 409);

  return rows.filter((row) => requiresOrigin(row.sources, row.quantity));
}

export function chosenOrigins(sources: AvailableOrigin[], counts: OriginCounts, quantity: number) {
  const chosen = sources.map((source) => ({
    lotId: source.lotId,
    quantity: Number(counts[originKey(source.lotId)] ?? 0),
  }));
  if (
    chosen.some(
      (entry, index) =>
        !Number.isInteger(entry.quantity) ||
        entry.quantity < 0 ||
        entry.quantity > sources[index]!.quantity,
    ) ||
    chosen.reduce((sum, entry) => sum + entry.quantity, 0) !== quantity
  )
    return undefined;

  return chosen.filter((entry) => entry.quantity > 0);
}

export function OriginQuantities({
  name,
  quantity,
  sources,
  counts,
  onChange,
}: Readonly<{
  name: string;
  quantity: number;
  sources: AvailableOrigin[];
  counts: OriginCounts;
  onChange: (counts: OriginCounts) => void;
}>) {
  const t = useTranslations();
  const assigned = Object.values(counts).reduce(
    (sum, value) => sum + Math.max(0, Number(value) || 0),
    0,
  );
  return (
    <fieldset className="stock-origins">
      <legend>{t('lots.allocate', { name, quantity })}</legend>
      {sources
        .filter((source) => source.quantity > 0)
        .map(({ lotId, lotNumber, quantity: available }) => (
          <label key={originKey(lotId)}>
            {t('lots.originAvailability', {
              origin:
                lotNumber === null ? t('lots.unassigned') : t('lots.number', { number: lotNumber }),
              available,
            })}
            <input
              type="number"
              min={0}
              max={available}
              step={1}
              value={counts[originKey(lotId)] ?? ''}
              onChange={(event) => onChange({ ...counts, [originKey(lotId)]: event.target.value })}
            />
          </label>
        ))}
      <output>
        {t(assigned > quantity ? 'adminUi.unitsOver' : 'adminUi.unitsLeft', {
          count: Math.abs(quantity - assigned),
        })}
      </output>
    </fieldset>
  );
}

export function StockAllocationDialog({
  choices,
  cancel,
  submit,
  busy,
}: Readonly<{
  choices: OriginChoice[];
  cancel: () => void;
  submit: (selection: ProductOrigins[]) => void;
  busy: boolean;
}>) {
  const t = useTranslations();
  const [byProduct, setByProduct] = useState<Record<string, OriginCounts>>({});
  const selected: ProductOrigins[] = choices.flatMap(({ productId, quantity, sources }) => {
    const origins: StockOrigin[] | undefined = chosenOrigins(
      sources,
      byProduct[productId] ?? {},
      quantity,
    );
    return origins ? [{ productId, origins }] : [];
  });
  function confirm(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selected.length === choices.length) submit(selected);
  }
  return (
    <AdminDialog
      title={t('lots.chooseOrigin')}
      action={t('lots.confirmOrigin')}
      close={cancel}
      submit={confirm}
      busy={busy}
      disabled={selected.length !== choices.length}
    >
      {choices.map((row) => (
        <OriginQuantities
          key={row.productId}
          {...row}
          counts={byProduct[row.productId] ?? {}}
          onChange={(counts) =>
            setByProduct((previous) => ({ ...previous, [row.productId]: counts }))
          }
        />
      ))}
    </AdminDialog>
  );
}
