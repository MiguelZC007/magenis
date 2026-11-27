import type { SaleCustomer } from '@magenis/api-contract';

export abstract class CustomerAccounts {
  abstract rename(id: string, name: string): Promise<void>;
  abstract lookup(phone: string): Promise<SaleCustomer | null>;
}
