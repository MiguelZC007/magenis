import type { Principal } from '@magenis/api-contract';
import type { Database } from '../../../../infrastructure/database/client.js';
import type { IdentityStore } from '../../application/auth-service.js';
export const publicIdentity = { id: true, name: true, role: true } as const;
export class PrismaIdentityStore implements IdentityStore {
  constructor(private readonly db: Database) {}
  create(name: string, phone: string, passwordHash: string) {
    return this.db.account.create({
      data: { name, phone, passwordHash, role: 'CUSTOMER' },
      select: publicIdentity,
    });
  }
  find(identifier: string, role: Principal['role']) {
    return this.db.account.findFirst({
      where: role === 'ADMIN' ? { role, email: identifier } : { role, phone: identifier },
    });
  }
}
