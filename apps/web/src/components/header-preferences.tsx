'use client';

import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { useColorScheme } from '@mui/material/styles';
import { useTranslations } from 'next-intl';
import { Suspense, useId, useState } from 'react';
import { LanguageSwitch } from './language-switch';
import { StoreIcon } from './store-icon';

const modes = ['system', 'light', 'dark'] as const;

export function HeaderPreferences() {
  const t = useTranslations('theme');
  const { mode = 'system', setMode } = useColorScheme();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const menuId = useId();
  const label = t('current', { mode: t(mode) });

  return (
    <div className="header-preferences">
      <IconButton
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-controls={anchor ? menuId : undefined}
        aria-expanded={!!anchor}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <StoreIcon name={mode} />
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ list: { id: menuId, 'aria-label': t('title') } }}
      >
        {modes.map((option) => (
          <MenuItem
            key={option}
            role="menuitemradio"
            aria-checked={mode === option}
            selected={mode === option}
            className="theme-option"
            onClick={() => {
              setMode(option);
              setAnchor(null);
            }}
          >
            <StoreIcon name={option} />
            {t(option)}
            {mode === option && <StoreIcon name="check" />}
          </MenuItem>
        ))}
      </Menu>
      <Suspense>
        <LanguageSwitch />
      </Suspense>
    </div>
  );
}
