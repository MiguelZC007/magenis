import { Prisma } from '../../generated/prisma/client.js';
import type { Database } from './client.js';
export async function serialTransaction<T>(
  db: Database,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  async function attemptTransaction(attempt: number): Promise<T> {
    try {
      return await db.$transaction(work, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (
        attempt >= 3 ||
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== 'P2034'
      )
        throw error;
      return attemptTransaction(attempt + 1);
    }
  }
  return attemptTransaction(0);
}
