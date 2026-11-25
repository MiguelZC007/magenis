import type { AdminAccounts } from '../../application/ports/admin-accounts.js';
import { hash } from 'argon2';
import type { Database } from '../../../../infrastructure/database/client.js';
import { serialTransaction } from '../../../../infrastructure/database/transaction.js';
import { BusinessError } from '../../../shared/business-error.js';
import type { AdminCommand } from '../../application/ports/admin-accounts.js';
export class PrismaAdministrators implements AdminAccounts {
  constructor(private db: Database) {}
  async save(input: AdminCommand) {
    const data = {
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      enabled: input.enabled,
    };
    if (!data.name) throw new BusinessError('INVALID_INPUT', 400);
    const passwordHash = input.password ? await hash(input.password) : undefined;
    await serialTransaction(this.db, async (tx) => {
      if (!input.id) {
        if (!passwordHash) throw new BusinessError('INVALID_INPUT', 400);
        await tx.account.create({ data: { ...data, role: 'ADMIN', passwordHash } });
        return;
      }
      const target = await tx.account.findFirstOrThrow({ where: { id: input.id, role: 'ADMIN' } });
      if (
        !data.enabled &&
        target.enabled &&
        (await tx.account.count({ where: { role: 'ADMIN', enabled: true } })) <= 1
      )
        throw new BusinessError('LAST_ADMIN');
      await tx.account.update({ where: { id: target.id }, data: { ...data, passwordHash } });
      if (!data.enabled || passwordHash)
        await tx.refreshSession.deleteMany({ where: { accountId: target.id } });
    });
  }
}
