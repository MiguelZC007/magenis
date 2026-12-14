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
import { useEffect, useRef, useState } from 'react';
import { DetailFields, TableAction, ViewDetails } from '@/components/record-dialog';
import { Link } from '@/i18n/navigation';
import { ApiError } from '@/lib/api/request';
import { authenticated } from '@/lib/api/session';
import { money } from '@/lib/money';
import {
  AdminFilters,
  AdminListStatus,
  AdminLoadError,
  AdminPageControls,
  useRouteAdminPage,
} from './admin-list';
import { AdminHeading, AdminTable } from './admin-ui';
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
    <PurchaseDialog
      title={title}
      action={action}
      submit={save}
      close={close}
      destructive={selected.kind === 'void'}
    >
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

const metrics = ['balance', 'profit', 'sales', 'investment', 'soldCost', 'expenses'] as const;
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
  const reportTable = useRef<HTMLElement>(null);
  function scrollColumns(direction: number) {
    const table = reportTable.current;
    if (table) table.scrollBy({ left: direction * Math.max(100, table.clientWidth - 112) });
  }
  return (
    <>
      <dl className="purchase-summary report-totals">
        {metrics.map((name) => (
          <div key={name} data-key-metric={name === 'balance' || name === 'profit' || undefined}>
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
      <h2 id="report-by-lot">{t('reports.byLot')}</h2>
      {report.lots.length === 0 ? (
        <p>{t('reports.noLots')}</p>
      ) : (
        <>
          <div className="admin-table-overflow-hint">
            <p>{t('adminUi.moreColumns')}</p>
            <div className="actions">
              <TableAction
                icon="previous"
                label={t('adminUi.previousColumns')}
                controls="report-table"
                onClick={() => scrollColumns(-1)}
              />
              <TableAction
                icon="next"
                label={t('adminUi.nextColumns')}
                controls="report-table"
                onClick={() => scrollColumns(1)}
              />
            </div>
          </div>
          <section
            id="report-table"
            ref={reportTable}
            className="table-wrap report-overflow"
            aria-labelledby="report-by-lot"
          >
            <table className="report-table">
              <thead>
                <tr>
                  <th scope="col">{t('panel.lots')}</th>
                  {lotColumns.map((name) => (
                    <th scope="col" key={name}>
                      {t('reports.' + name)}
                    </th>
                  ))}
                  <th scope="col">{t('adminTable.actions')}</th>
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
                    <td>
                      <ViewDetails title={t('lots.number', { number: lot.lotNumber })}>
                        <DetailFields
                          fields={(['balance', ...lotColumns] as const).map((name) => [
                            t(
                              'reports.' +
                                (name === 'profit' && lot.unitsWithUnknownCost
                                  ? 'partialProfit'
                                  : name),
                            ),
                            money(lot[name], locale),
                          ])}
                        />
                        {lot.unitsWithUnknownCost > 0 && (
                          <p>
                            {t('reports.unknownCost', {
                              units: lot.unitsWithUnknownCost,
                              amount: money(lot.salesWithUnknownCost, locale),
                            })}
                          </p>
                        )}
                      </ViewDetails>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  );
}

export function ProfitReports() {
  const t = useTranslations();
  const locale = useLocale();
  const [today] = useState(bolivianToday);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeZone: 'UTC' });
  const expenses = useRouteAdminPage<Expense>(api.reports.expenses, ['from', 'to'], {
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
    <section className="admin-page admin-report">
      <AdminHeading
        title={t('panel.reports')}
        action={
          <Button variant="contained" onClick={() => setSelected({ kind: 'save' })}>
            {t('reports.newExpense')}
          </Button>
        }
      />
      <AdminFilters
        {...expenses}
        fields={[
          { name: 'from', label: t('adminTable.from'), type: 'date' },
          { name: 'to', label: t('adminTable.to'), type: 'date' },
        ]}
      />
      {!current && <output>{t('common.loading')}</output>}
      {!!current?.error && (
        <AdminLoadError error={current.error} retry={() => setRevision((value) => value + 1)} />
      )}
      {current?.data && <ReportValues report={current.data} />}
      <h2>{t('reports.expenses')}</h2>
      <AdminListStatus {...expenses} />
      {!!expenses.data?.items.length && (
        <AdminTable
          rows={expenses.data.items}
          rowKey={({ id }) => id}
          title={(expense) => expense.concept}
          renderActions={(expense) => (
            <>
              <TableAction
                icon="edit"
                label={t('editor.edit')}
                onClick={() => setSelected({ kind: 'save', expense })}
              />
              <TableAction
                icon="void"
                label={t('reports.voidExpense')}
                onClick={() => setSelected({ kind: 'void', expense })}
              />
            </>
          )}
          columns={[
            { heading: t('reports.concept'), renderCell: (expense) => expense.concept },
            {
              heading: t('adminTable.date'),
              renderCell: (expense) => date.format(new Date(expense.date)),
            },
            {
              heading: t('panel.lots'),
              renderCell: (expense) =>
                expense.lotNumber === null
                  ? t('reports.general')
                  : t('lots.number', { number: expense.lotNumber }),
            },
            {
              heading: t('reports.amount'),
              kind: 'number',
              renderCell: (expense) => money(expense.amount, locale),
            },
          ]}
        />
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
