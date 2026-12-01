'use client';

import {
  type AdminPage,
  API_ENDPOINTS as api,
  type Expense,
  type LotSummary,
  type ProfitReport,
} from '@magenis/api-contract';
import Button from '@mui/material/Button';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Feedback } from '@/components/feedback';
import { Link } from '@/i18n/navigation';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { money } from '@/lib/money';
import { AdminFilters, AdminListStatus, AdminPageControls, useAdminPage } from './admin-list';
import { bolivianToday, formMoney, formValue, PurchaseDialog } from './purchase-dialog';

type ExpenseAction = { kind: 'save'; expense?: Expense } | { kind: 'void'; expense: Expense };

function ExpenseDialog({
  selected,
  close,
  refresh,
}: Readonly<{ selected: ExpenseAction; close: () => void; refresh: () => void }>) {
  const t = useTranslations();
  const { expense } = selected;
  const [id] = useState(() => expense?.id ?? crypto.randomUUID());

  async function save(data: FormData) {
    if (selected.kind === 'void') {
      await authenticated(api.reports.voidExpense, { params: { expenseId: id } });
    } else {
      const lotNumber = formValue(data, 'lot');
      const lot = lotNumber
        ? (
            await authenticated<AdminPage<LotSummary>>(api.lots.page, {
              query: { q: lotNumber },
            })
          ).items[0]
        : undefined;
      if (lotNumber && !lot) throw new ApiError('LOT_NOT_FOUND', 404);
      await authenticated(api.reports.saveExpense, {
        body: {
          id,
          date: formValue(data, 'date'),
          amount: formMoney(data),
          concept: formValue(data, 'concept'),
          lotId: lot?.id ?? null,
        },
      });
    }
    refresh();
  }

  const action = selected.kind === 'void' ? t('reports.voidExpense') : t('editor.save');
  const titleKey = expense ? 'reports.editExpense' : 'reports.newExpense';
  const title = selected.kind === 'void' ? action : t(titleKey);
  return (
    <PurchaseDialog title={title} action={action} submit={save} close={close}>
      {selected.kind === 'void' ? (
        <p>{t('reports.confirmVoid', { concept: selected.expense.concept })}</p>
      ) : (
        <>
          <label>
            {t('adminTable.date')}
            <input
              type="date"
              name="date"
              required
              defaultValue={expense?.date ?? bolivianToday()}
            />
          </label>
          <label>
            {t('reports.concept')}
            <input name="concept" required maxLength={200} defaultValue={expense?.concept} />
          </label>
          <label>
            {t('reports.amount')}
            <input
              type="number"
              name="amount"
              min="0.01"
              max="21474836.47"
              step="0.01"
              required
              defaultValue={expense ? expense.amount / 100 : undefined}
            />
          </label>
          <label>
            {t('reports.optionalLot')}
            <input
              type="number"
              name="lot"
              min="1"
              step="1"
              defaultValue={expense?.lotNumber ?? undefined}
            />
          </label>
        </>
      )}
    </PurchaseDialog>
  );
}

const metrics = ['sales', 'investment', 'expenses', 'balance', 'soldCost', 'profit'] as const;
const lotColumns = [
  'sales',
  'investment',
  'expenses',
  'soldCost',
  'profit',
  'recovered',
  'recoveryTarget',
  'pending',
] as const;

function ReportValues({ report }: Readonly<{ report: ProfitReport }>) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <>
      <dl className="purchase-summary report-totals">
        {metrics.map((name) => (
          <div key={name}>
            <dt>
              {t(
                'reports.' +
                  (name === 'profit' && report.unitsWithUnknownCost ? 'partialProfit' : name),
              )}
            </dt>
            <dd data-negative={report[name] < 0}>{money(report[name], locale)}</dd>
          </div>
        ))}
      </dl>
      {report.unitsWithUnknownCost > 0 && (
        <p>
          {t('reports.unknownCost', {
            units: report.unitsWithUnknownCost,
            amount: money(report.salesWithUnknownCost, locale),
          })}
        </p>
      )}
      <h2>{t('reports.byLot')}</h2>
      {report.lots.length === 0 ? (
        <p>{t('reports.noLots')}</p>
      ) : (
        <div className="table-wrap">
          <table className="report-table">
            <thead>
              <tr>
                <th scope="col">{t('panel.lots')}</th>
                {lotColumns.map((name) => (
                  <th scope="col" key={name}>
                    {t('reports.' + name)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.lots.map((lot) => (
                <tr key={lot.lotId}>
                  <th scope="row">
                    <Link href={'/admin/lots/' + lot.lotId}>
                      {t('lots.number', { number: lot.lotNumber })}
                    </Link>
                  </th>
                  {lotColumns.map((name) => (
                    <td key={name}>{money(lot[name], locale)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function ProfitReports() {
  const t = useTranslations();
  const locale = useLocale();
  const [today] = useState(bolivianToday);
  const expenses = useAdminPage<Expense>(api.reports.expenses, {
    initialFilters: { from: today.slice(0, 7) + '-01', to: today },
  });
  const { from, to } = expenses.filters;
  const [selected, setSelected] = useState<ExpenseAction>();
  const [revision, setRevision] = useState(0);
  const [summary, setSummary] = useState<{ key: string; data?: ProfitReport; error?: unknown }>();
  const key = JSON.stringify([from, to, revision]);
  const current = summary?.key === key ? summary : undefined;

  useEffect(() => {
    const controller = new AbortController();
    authenticated<ProfitReport>(api.reports.profit, {
      query: { ...(from && { from }), ...(to && { to }) },
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setSummary({ key, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setSummary({ key, error });
      });
    return () => controller.abort();
  }, [from, to, key]);

  return (
    <section className="panel">
      <h1>{t('panel.reports')}</h1>
      <AdminFilters
        {...expenses}
        fields={[
          { name: 'from', label: t('adminTable.from'), type: 'date' },
          { name: 'to', label: t('adminTable.to'), type: 'date' },
        ]}
      />
      {!current && <output>{t('common.loading')}</output>}
      {!!current?.error && <Feedback error={current.error} />}
      {current?.data && <ReportValues report={current.data} />}
      <div className="admin-list-toolbar purchase-toolbar">
        <h2>{t('reports.expenses')}</h2>
        <Button variant="contained" onClick={() => setSelected({ kind: 'save' })}>
          {t('reports.newExpense')}
        </Button>
      </div>
      <AdminListStatus {...expenses} />
      {!!expenses.data?.items.length && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">{t('adminTable.date')}</th>
                <th scope="col">{t('reports.concept')}</th>
                <th scope="col">{t('panel.lots')}</th>
                <th scope="col">{t('reports.amount')}</th>
                <th scope="col">{t('adminTable.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {expenses.data.items.map((expense) => (
                <tr key={expense.id}>
                  <td>{expense.date}</td>
                  <th scope="row">{expense.concept}</th>
                  <td>
                    {expense.lotNumber === null
                      ? t('reports.general')
                      : t('lots.number', { number: expense.lotNumber })}
                  </td>
                  <td>{money(expense.amount, locale)}</td>
                  <td>
                    <div className="actions">
                      <Button onClick={() => setSelected({ kind: 'save', expense })}>
                        {t('editor.edit')}
                      </Button>
                      <Button color="error" onClick={() => setSelected({ kind: 'void', expense })}>
                        {t('reports.voidExpense')}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AdminPageControls {...expenses} />
      {selected && (
        <ExpenseDialog
          selected={selected}
          close={() => setSelected(undefined)}
          refresh={() => {
            setRevision((previous) => previous + 1);
            expenses.refresh();
          }}
        />
      )}
    </section>
  );
}
