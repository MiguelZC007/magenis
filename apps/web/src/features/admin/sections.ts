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
export const adminSections = [
  'checkout',
  ...panelSections,
  'lots',
  'reports',
  'statistics',
] as const;
