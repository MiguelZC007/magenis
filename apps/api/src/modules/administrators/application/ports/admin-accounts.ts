export interface AdminCommand {
  id?: string;
  name: string;
  email: string;
  enabled: boolean;
  password?: string;
}
export abstract class AdminAccounts {
  abstract save(input: AdminCommand): Promise<void>;
}
