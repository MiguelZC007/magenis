'use client';

import type { AdminRow, Endpoint } from '@magenis/api-contract';
import Autocomplete from '@mui/material/Autocomplete';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { Feedback } from '@/components/feedback';
import { StoreIcon } from '@/components/store-icon';
import { useAdminPage } from './admin-list';

type SearchProps<T> = {
  endpoint: Endpoint;
  label: string;
  empty: string;
  disabled: boolean;
  initialFilters: Record<string, string>;
  toOption: (row: AdminRow) => T | undefined;
  render: (option: T) => ReactNode;
  onSelect: (option: T) => void;
  onCreate?: (query: string) => void;
};

export function CashierSearch<T extends { id: string; name: string }>({
  endpoint,
  label,
  empty,
  disabled,
  initialFilters,
  toOption,
  render,
  onSelect,
  onCreate,
}: Readonly<SearchProps<T>>) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const list = useAdminPage<AdminRow>(endpoint, { initialFilters, searchOnly: true });
  const input = list.filters.q ?? '';
  const query = input.trim();
  const actions = {
    previous: t('adminTable.previous'),
    next: t('adminTable.next'),
    create: t('checkout.createCustomer'),
    retry: t('common.retry'),
  };
  type Option = T | keyof typeof actions;
  const options: Option[] = [];
  if (list.data) {
    for (const row of list.data.items) {
      const option = toOption(row);
      if (option) options.push(option);
    }
    if (list.page > 1) options.push('previous');
    if (list.data.hasMore) options.push('next');
    if (onCreate) options.push('create');
  }
  if (list.error) options.push('retry');

  function select(option: Option | null) {
    if (!option) return;
    if (option === 'next' || option === 'previous') {
      list.setPage(list.page + (option === 'next' ? 1 : -1));
      return;
    }
    if (option === 'retry') {
      list.refresh();
      return;
    }
    setOpen(false);
    if (option === 'create') {
      onCreate?.(query);
      return;
    }
    list.setFilter('q', '');
    onSelect(option);
  }

  return (
    <>
      <Autocomplete<Option>
        className="cashier-search"
        size="small"
        disabled={disabled}
        forcePopupIcon={false}
        autoHighlight
        clearOnBlur={false}
        disableCloseOnSelect
        open={open && !!query && !disabled}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        value={null}
        inputValue={input}
        onInputChange={(_, value, reason) => {
          if (reason === 'input' || reason === 'clear') list.setFilter('q', value);
        }}
        onChange={(_, option) => select(option)}
        options={options}
        filterOptions={(results) => results}
        getOptionKey={(option) => (typeof option === 'string' ? option : option.id)}
        getOptionLabel={(option) => (typeof option === 'string' ? actions[option] : option.name)}
        loading={!list.data && !list.error}
        loadingText={t('common.loading')}
        noOptionsText={empty}
        clearText={t('checkout.clearSearch')}
        slotProps={{ listbox: { className: 'cashier-options' } }}
        renderOption={({ key, ...props }, option) => (
          <li key={key} {...props}>
            {typeof option === 'string' ? (
              <div className="cashier-option-action">
                {option === 'create' && !list.data?.total && <span>{empty}</span>}
                {option === 'retry' && <Feedback error={list.error} />}
                <strong>{actions[option]}</strong>
              </div>
            ) : (
              render(option)
            )}
          </li>
        )}
        renderInput={(params) => (
          <TextField
            {...params}
            placeholder={label}
            slotProps={{
              ...params.slotProps,
              input: { ...params.slotProps.input, startAdornment: <StoreIcon name="search" /> },
              htmlInput: { ...params.slotProps.htmlInput, 'aria-label': label, maxLength: 200 },
            }}
          />
        )}
      />
      {onCreate && (
        <Button
          variant="outlined"
          disabled={disabled}
          aria-haspopup="dialog"
          startIcon={<StoreIcon name="increase" />}
          onClick={() => onCreate(query)}
        >
          {t('checkout.newCustomer')}
        </Button>
      )}
    </>
  );
}
