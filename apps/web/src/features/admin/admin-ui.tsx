'use client';

import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTranslations } from 'next-intl';
import { type ReactNode, type SubmitEvent, useEffect, useId, useRef, useState } from 'react';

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
  kind?: 'number' | 'action' | 'detail' | 'status';
};

export function AdminCellText({ children }: Readonly<{ children: string }>) {
  const t = useTranslations('adminUi');
  const id = useId();
  const text = useRef<HTMLSpanElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);

  useEffect(() => {
    const element = text.current;
    if (expanded || !element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      setClipped(element.scrollHeight > element.clientHeight);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded]);

  return (
    <>
      <span id={id} ref={text} className="admin-cell-text" data-expanded={expanded}>
        {children}
      </span>
      {clipped && (
        <button
          type="button"
          className="admin-cell-toggle"
          aria-controls={id}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {t(expanded ? 'showLess' : 'showMore')}
        </button>
      )}
    </>
  );
}

export function AdminTable<Row>({
  rows,
  rowKey,
  columns,
}: Readonly<{
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  columns: readonly Column<Row>[];
}>) {
  return (
    <div className="admin-records">
      {/* biome-ignore lint/a11y/noRedundantRoles: Keep table semantics when CSS uses a grid. */}
      <table role="table" className="admin-record-table">
        <thead>
          <tr>
            {columns.map(({ heading, kind }) => (
              <th key={heading} scope="col" data-kind={kind}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map(({ heading, renderCell, kind }, index) => {
                const value = renderCell(row);
                return index === 0 ? (
                  <th key={heading} scope="row">
                    {typeof value === 'string' ? <AdminCellText>{value}</AdminCellText> : value}
                  </th>
                ) : (
                  <td key={heading} data-kind={kind} data-empty={value == null || undefined}>
                    {kind !== 'action' && (
                      <span className="admin-cell-label" aria-hidden="true">
                        {heading}
                      </span>
                    )}
                    {value}
                  </td>
                );
              })}
            </tr>
          ))}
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
