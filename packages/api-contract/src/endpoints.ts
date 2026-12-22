type Method = 'GET' | 'POST';
function route<const M extends Method, const P extends string>(method: M, path: P) {
  return { method, path } as const;
}

export const API_PREFIX = '/api';
export const API_ENDPOINTS = {
  auth: {
    register: route('POST', '/auth/register'),
    signIn: route('POST', '/auth/sign-in'),
    adminSignIn: route('POST', '/auth/admin/sign-in'),
    refresh: route('POST', '/auth/refresh'),
    signOut: route('POST', '/auth/sign-out'),
    me: route('GET', '/auth/me'),
  },
  catalog: {
    discounts: {
      list: route('GET', '/admin/discounts'),
      save: route('POST', '/admin/discounts'),
      assign: route('POST', '/admin/discounts/assign'),
      remove: route('POST', '/admin/discounts/remove'),
    },
    products: {
      list: route('GET', '/products'),
      index: route('GET', '/catalog/product-index'),
      bySlug: route('GET', '/products/:slug'),
      manage: route('GET', '/admin/products'),
      page: route('GET', '/admin/products/page'),
      detail: route('GET', '/admin/products/:productId'),
      publication: route('POST', '/admin/products/:productId/publication'),
      save: route('POST', '/admin/products'),
    },
    categories: {
      list: route('GET', '/categories'),
      previews: route('GET', '/categories/previews'),
      manage: route('GET', '/admin/categories'),
      page: route('GET', '/admin/categories/page'),
      save: route('POST', '/admin/categories'),
    },
    options: route('GET', '/admin/catalog/options'),
    media: {
      preview: route('GET', '/admin/media/:key'),
      upload: route('POST', '/admin/media'),
      image: route('GET', '/media/:key'),
    },
    subcategories: {
      manage: route('GET', '/admin/subcategories'),
      page: route('GET', '/admin/subcategories/page'),
      save: route('POST', '/admin/subcategories'),
    },
  },
  customers: {
    list: route('GET', '/admin/customers'),
    page: route('GET', '/admin/customers/page'),
    lookup: route('GET', '/admin/customers/lookup'),
    create: route('POST', '/admin/customers'),
    rename: route('POST', '/admin/customers/:customerId/name'),
  },
  administrators: {
    list: route('GET', '/admin/administrators'),
    page: route('GET', '/admin/administrators/page'),
    save: route('POST', '/admin/administrators'),
  },
  inventory: {
    list: route('GET', '/admin/inventory'),
    page: route('GET', '/admin/inventory/page'),
    sources: route('GET', '/admin/inventory/:productId/sources'),
    adjust: route('POST', '/admin/inventory/:productId/adjust'),
  },
  lots: {
    page: route('GET', '/admin/lots'),
    create: route('POST', '/admin/lots'),
    detail: route('GET', '/admin/lots/:lotId'),
    link: route('POST', '/admin/lots/:lotId/products'),
    unlink: route('POST', '/admin/lots/:lotId/products/:productId/unlink'),
  },
  reports: {
    profit: route('GET', '/admin/reports/profit'),
    expenses: route('GET', '/admin/reports/expenses'),
    saveExpense: route('POST', '/admin/reports/expenses'),
    voidExpense: route('POST', '/admin/reports/expenses/:expenseId/void'),
  },
  analytics: {
    activity: route('POST', '/analytics/activity'),
    view: route('POST', '/analytics/views'),
    summary: route('GET', '/admin/analytics/summary'),
    ranking: route('GET', '/admin/analytics/products'),
    device: route('POST', '/admin/analytics/device'),
    review: route('POST', '/admin/analytics/review'),
  },
  cart: { review: route('POST', '/cart/review') },
  quotations: {
    submit: route('POST', '/quotations'),
    mine: route('GET', '/quotations/mine'),
    list: route('GET', '/admin/quotations'),
    page: route('GET', '/admin/quotations/page'),
    approve: route('POST', '/quotations/:quotationId/approve'),
    reject: route('POST', '/quotations/:quotationId/reject'),
  },
  sales: {
    list: route('GET', '/admin/sales'),
    page: route('GET', '/admin/sales/page'),
    create: route('POST', '/admin/sales'),
    cancel: route('POST', '/admin/sales/:saleId/cancel'),
  },
} as const;

export type Endpoint = Readonly<{ method: Method; path: string }>;
export function endpointPath(endpoint: Endpoint, params: Record<string, string> = {}) {
  return (
    API_PREFIX +
    endpoint.path.replace(/:([A-Za-z]\w*)/g, (_, key: string) => {
      const value = params[key];
      if (!value) throw new Error('Missing route parameter: ' + key);
      return encodeURIComponent(value);
    })
  );
}
