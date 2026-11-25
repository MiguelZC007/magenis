import type { AdminRow } from '@magenis/api-contract';
export abstract class PanelReader {
  abstract products(): Promise<AdminRow[]>;
  abstract categories(): Promise<AdminRow[]>;
  abstract subcategories(): Promise<AdminRow[]>;
  abstract accounts(role: 'CUSTOMER' | 'ADMIN'): Promise<AdminRow[]>;
  abstract sales(): Promise<AdminRow[]>;
}
