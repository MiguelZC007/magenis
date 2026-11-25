export abstract class CustomerAccounts {
  abstract rename(id: string, name: string): Promise<void>;
}
