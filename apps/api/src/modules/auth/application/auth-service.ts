import { parsePhoneNumberFromString } from 'libphonenumber-js';
import type { Principal } from '@magenis/api-contract';
import { BusinessError } from '../../shared/business-error.js';

export interface Identity extends Principal {
  passwordHash: string;
  enabled: boolean;
}
export interface IdentityStore {
  create(name: string, phone: string, hash: string): Promise<Principal>;
  find(identifier: string, role: Principal['role']): Promise<Identity | null>;
}
export interface Passwords {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
}
function normalizePhone(input: string) {
  const phone = parsePhoneNumberFromString(input, 'BO');
  if (!phone?.isValid()) throw new BusinessError('INVALID_PHONE', 400);
  return phone.number;
}
export class AuthService {
  constructor(
    private readonly store: IdentityStore,
    private readonly passwords: Passwords,
  ) {}
  async register(name: string, phone: string, password: string) {
    if (!name.trim()) throw new BusinessError('INVALID_INPUT', 400);
    return this.store.create(
      name.trim(),
      normalizePhone(phone),
      await this.passwords.hash(password),
    );
  }
  async signIn(identifier: string, password: string, role: Principal['role']): Promise<Principal> {
    const key = role === 'CUSTOMER' ? normalizePhone(identifier) : identifier.trim().toLowerCase();
    const account = await this.store.find(key, role);
    if (!account?.enabled || !(await this.passwords.verify(account.passwordHash, password)))
      throw new BusinessError('UNAUTHORIZED', 401);
    return { id: account.id, name: account.name, role: account.role };
  }
}
