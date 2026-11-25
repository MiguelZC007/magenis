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
    products: {
      list: route('GET', '/products'),
      bySlug: route('GET', '/products/:slug'),
      manage: route('GET', '/admin/products'),
      save: route('POST', '/admin/products'),
    },
    categories: {
      list: route('GET', '/categories'),
      previews: route('GET', '/categories/previews'),
      manage: route('GET', '/admin/categories'),
      save: route('POST', '/admin/categories'),
    },
    media: { upload: route('POST', '/admin/media'), image: route('GET', '/media/:key') },
    subcategories: {
      manage: route('GET', '/admin/subcategories'),
      save: route('POST', '/admin/subcategories'),
    },
  },
  customers: {
    list: route('GET', '/admin/customers'),
    rename: route('POST', '/admin/customers/:customerId/name'),
  },
  administrators: {
    list: route('GET', '/admin/administrators'),
    save: route('POST', '/admin/administrators'),
  },
  inventory: {
    list: route('GET', '/admin/inventory'),
    adjust: route('POST', '/admin/inventory/:productId/adjust'),
  },
  cart: { review: route('POST', '/cart/review') },
  quotations: {
    submit: route('POST', '/quotations'),
    mine: route('GET', '/quotations/mine'),
    list: route('GET', '/admin/quotations'),
    approve: route('POST', '/quotations/:quotationId/approve'),
    reject: route('POST', '/quotations/:quotationId/reject'),
  },
  sales: {
    list: route('GET', '/admin/sales'),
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
