'use client';

import {
  type AnalyticsPage,
  type AnalyticsSource,
  API_ENDPOINTS,
  type Endpoint,
} from '@magenis/api-contract';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { request } from '@/lib/api/request';
import { campaignSource } from './campaign-source';

const tabKey = 'magenis.analytics.tab';
let tab: Promise<string> | undefined;
let pending = Promise.resolve();
let firstView = true;

function rememberTab(id: string) {
  try {
    sessionStorage.setItem(tabKey, id);
  } catch {
    // The current document can still use an in-memory tab ID.
  }
  return id;
}

function releaseOnPageHide() {
  return new Promise<void>((release) => {
    window.addEventListener(
      'pagehide',
      () => {
        tab = undefined;
        release();
      },
      { once: true },
    );
  });
}

function reserveTab(id: string) {
  const locks = navigator.locks;
  if (!locks) return Promise.resolve(rememberTab(id));

  // Duplicating a browser tab can copy sessionStorage. Claim the ID for this tab.
  return new Promise<string>((resolve) => {
    void locks
      .request(tabKey + '/' + id, { ifAvailable: true }, (lock) => {
        resolve(rememberTab(lock ? id : crypto.randomUUID()));
        if (lock) return releaseOnPageHide();
      })
      .catch(() => resolve(rememberTab(id)));
  });
}

function readTabId() {
  try {
    const stored = sessionStorage.getItem(tabKey);
    if (stored) return stored;
  } catch {
    // Storage may be disabled.
  }
  return crypto.randomUUID();
}

function currentTab() {
  tab ??= reserveTab(readTabId());
  return tab;
}

function send(endpoint: Endpoint, details?: object) {
  pending = pending
    .then(async () => {
      const tabId = await currentTab();
      const deliver = () =>
        request(endpoint, {
          body: { ...details, tabId },
          signal: AbortSignal.timeout(5_000),
        });
      // Serialize first requests across tabs so both use the same server-issued cookie.
      if (navigator.locks) await navigator.locks.request('magenis.analytics.send', deliver);
      else await deliver();
    })
    .catch(() => {
      // Analytics must never block storefront actions.
    });
}

// Only send a channel, never the referring URL, search terms or campaign identifiers.
function channel(): AnalyticsSource {
  const campaign = campaignSource(new URLSearchParams(window.location.search).get('utm_source'));
  if (campaign) return campaign;
  if (!document.referrer) return 'direct';
  const referrer = new URL(document.referrer);
  if (referrer.origin === window.location.origin) return 'direct';
  const host = referrer.hostname;
  if (/(^|\.)google\.(com(\.[a-z]{2})?|[a-z]{2}|co\.[a-z]{2})$/.test(host)) return 'google';
  if (/(^|\.)(facebook\.com|fb\.com)$/.test(host)) return 'facebook';
  if (/(^|\.)instagram\.com$/.test(host)) return 'instagram';
  if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host)) return 'whatsapp';
  return 'other';
}

export function trackQuotation() {
  if (crypto.randomUUID)
    send(API_ENDPOINTS.analytics.view, {
      id: crypto.randomUUID(),
      page: 'quotation',
      reload: false,
    });
}

export function TrackStorePage({
  page,
  productId,
}: Readonly<{ page: AnalyticsPage; productId?: string }>) {
  const pathname = usePathname();
  const recorded = useRef<string | null>(null);

  useEffect(() => {
    if (!crypto.randomUUID) return;
    function record() {
      if (document.visibilityState !== 'visible') return;
      if (recorded.current === pathname) {
        send(API_ENDPOINTS.analytics.activity);
        return;
      }
      recorded.current = pathname;
      const [navigation] = performance.getEntriesByType(
        'navigation',
      ) as PerformanceNavigationTiming[];
      const reload = firstView && navigation?.type === 'reload';
      firstView = false;
      send(API_ENDPOINTS.analytics.view, {
        id: crypto.randomUUID(),
        page,
        productId,
        reload,
        source: channel(),
      });
    }
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      recorded.current = null;
      record();
    }
    record();
    const timer = window.setInterval(record, 60_000);
    document.addEventListener('visibilitychange', record);
    window.addEventListener('pageshow', restore);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', record);
      window.removeEventListener('pageshow', restore);
    };
  }, [page, pathname, productId]);

  return null;
}
