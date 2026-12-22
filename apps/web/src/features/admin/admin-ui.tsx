'use client';

import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTranslations } from 'next-intl';
import { type ReactNode, type SubmitEvent, useId, useState } from 'react';
import { DetailFields, ViewDetails } from '@/components/record-dialog';

export function AdminHeading({
  title,
  action,
  back,
  headingId,
}: Readonly<{ title: string; action?: ReactNode; back?: ReactNode; headingId?: string }>) {
  return (
    <header className="admin-heading">
      {back && <div className="admin-heading-back">{back}</div>}
      <h1 id={headingId}>{title}</h1>
      {action}
    </header>
  );
}

type Column<Row> = {
  heading: string;
  renderCell: (row: Row) => ReactNode;
  kind?: 'number' | 'detail' | 'status';
};

export function AdminTable<Row>({
  rows,
  rowKey,
  columns,
  title,
  receipt = false,
  renderDetails,
  renderActions,
  preview,
}: Readonly<{
  preview?: { heading: string; render: (row: Row, open: () => void) => ReactNode };
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  columns: readonly Column<Row>[];
  title: (row: Row) => string;
  receipt?: boolean;
  renderDetails?: (row: Row) => ReactNode;
  renderActions?: (row: Row) => ReactNode;
}>) {
  const t = useTranslations('adminTable');
  const [selected, setSelected] = useState<string>();
  return (
    <div className="admin-records">
      {/* biome-ignore lint/a11y/noRedundantRoles: Keep table semantics when CSS uses a grid. */}
      <table role="table" className="admin-record-table" data-preview={!!preview}>
        <thead>
          <tr>
            {preview && (
              <th scope="col" data-kind="preview">
                {preview.heading}
              </th>
            )}
            {columns.map(({ heading, kind }) => (
              <th key={heading} scope="col" data-kind={kind}>
                {heading}
              </th>
            ))}
            <th scope="col" data-kind="action">
              {t('actions')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const id = rowKey(row);
            const setOpen = (open: boolean) => setSelected(open ? id : undefined);
            const cells = columns.map((column) => ({ ...column, value: column.renderCell(row) }));
            return (
              <tr key={rowKey(row)}>
                {preview && <td data-kind="preview">{preview.render(row, () => setOpen(true))}</td>}
                {cells.map(({ heading, value, kind }, index) => {
                  const content =
                    typeof value === 'string' && (index === 0 || kind === 'detail') ? (
                      <span key={heading} className="admin-cell-text">
                        {value}
                      </span>
                    ) : (
                      value
                    );
                  return index === 0 ? (
                    <th key={heading} scope="row">
                      {content}
                    </th>
                  ) : (
                    <td key={heading} data-kind={kind} data-empty={value == null || undefined}>
                      <span className="admin-cell-label" aria-hidden="true">
                        {heading}
                      </span>
                      {content}
                    </td>
                  );
                })}
                <td data-kind="action">
                  <div className="record-actions">
                    <ViewDetails
                      title={title(row)}
                      receipt={receipt}
                      disclosure={{ open: selected === id, setOpen }}
                    >
                      {!receipt && (
                        <DetailFields
                          fields={cells.slice(1).map(({ heading, value }) => [heading, value])}
                        />
                      )}
                      {renderDetails?.(row)}
                    </ViewDetails>
                    {renderActions?.(row)}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function AdminStatus({
  tone,
  children,
}: Readonly<{ tone?: 'positive' | 'attention' | 'negative'; children: ReactNode }>) {
  return (
    <span className="admin-status" data-tone={tone}>
      {children}
    </span>
  );
}

export function AdminDialog({
  title,
  action,
  close,
  submit,
  busy = false,
  disabled = false,
  destructive = false,
  wide = false,
  children,
}: Readonly<{
  title: string;
  action: string;
  close: () => void;
  submit: (event: SubmitEvent<HTMLFormElement>) => void;
  busy?: boolean;
  disabled?: boolean;
  destructive?: boolean;
  wide?: boolean;
  children: ReactNode;
}>) {
  const t = useTranslations('editor');
  const compact = useMediaQuery('(max-width:720px)', { noSsr: true });
  const id = useId();
  return (
    <Dialog
      open
      fullWidth
      fullScreen={wide && compact}
      maxWidth={wide ? 'md' : 'sm'}
      onClose={() => {
        if (!busy) close();
      }}
      aria-labelledby={id}
      className="admin-dialog"
    >
      <DialogTitle id={id}>{title}</DialogTitle>
      <form className="admin-dialog-form" onSubmit={submit} aria-busy={busy}>
        <DialogContent className="admin-dialog-fields">{children}</DialogContent>
        <DialogActions className="admin-dialog-actions">
          <Button onClick={close} disabled={busy}>
            {t('close')}
          </Button>
          <Button
            variant="contained"
            type="submit"
            color={destructive ? 'error' : 'primary'}
            disabled={busy || disabled}
          >
            {action}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
