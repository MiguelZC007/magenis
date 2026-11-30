import { Prisma } from '../../generated/prisma/client.js';
import type { Database } from './client.js';
function isWriteConflict(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return error.code === 'P2034';
  return (
    error instanceof Error &&
    error.name === 'DriverAdapterError' &&
    (error.cause as { kind?: string } | undefined)?.kind === 'TransactionWriteConflict'
  );
}

export async function serialTransaction<T>(
  db: Database,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  async function attemptTransaction(attempt: number): Promise<T> {
    try {
      return await db.$transaction(work, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (attempt >= 3 || !isWriteConflict(error)) throw error;
      return attemptTransaction(attempt + 1);
    }
  }
  return attemptTransaction(0);
}
