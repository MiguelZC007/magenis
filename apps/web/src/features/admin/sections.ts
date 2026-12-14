export const panelSections = [
  'categories',
  'subcategories',
  'products',
  'customers',
  'administrators',
  'inventory',
  'quotations',
  'sales',
] as const;
export type Section = (typeof panelSections)[number];
export const adminGroups = [
  { name: 'operation', sections: ['checkout', 'quotations', 'sales'] },
  { name: 'catalog', sections: ['products', 'discounts', 'categories', 'subcategories'] },
  { name: 'stock', sections: ['inventory', 'lots'] },
  { name: 'management', sections: ['customers', 'administrators'] },
  { name: 'analysis', sections: ['reports', 'statistics'] },
] as const;

export type AdminDestination = 'home' | (typeof adminGroups)[number]['sections'][number];
