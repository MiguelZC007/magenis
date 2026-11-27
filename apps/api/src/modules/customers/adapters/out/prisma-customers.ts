import type { CustomerAccounts } from '../../application/ports/customer-accounts.js';
import type { Database } from '../../../../infrastructure/database/client.js';
import { BusinessError } from '../../../shared/business-error.js';
import { normalizePhone } from '../../domain/phone.js';
export class PrismaCustomers implements CustomerAccounts {
  constructor(private readonly db: Database) {}
  async lookup(input: string) {
    const phone = normalizePhone(input);
    const account = await this.db.account.findUnique({
      where: { phone, role: 'CUSTOMER' },
      select: { id: true, name: true },
    });
    return account && { ...account, phone };
  }

  async rename(id: string, name: string) {
    if (!name.trim()) throw new BusinessError('INVALID_INPUT', 400);
    const result = await this.db.account.updateMany({
      where: { id, role: 'CUSTOMER' },
      data: { name: name.trim() },
    });
    if (!result.count) throw new BusinessError('NOT_FOUND', 404);
  }
}
