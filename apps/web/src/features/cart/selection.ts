'use client';
import { z } from 'zod';
import type { Selection } from '@magenis/api-contract';
const KEY = 'magenis.cart.v1';
const stored = z.object({
  requestId: z.uuid(),
  items: z.array(
    z.object({
      productId: z.uuid(),
      quantity: z.number().int().positive(),
      expectedPrice: z.number().int().nonnegative(),
    }),
  ),
});
export function loadCart() {
  try {
    const data = stored.safeParse(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    if (data.success) return data.data;
  } catch {}
  return { requestId: crypto.randomUUID(), items: [] as Selection[] };
}
export function saveCart(items: Selection[]) {
  localStorage.setItem(KEY, JSON.stringify({ requestId: crypto.randomUUID(), items }));
}
