// A transaction uses one PostgreSQL connection. Keep stock writes ordered.
export async function inSequence<T>(items: readonly T[], work: (item: T) => Promise<unknown>) {
  await items.reduce(async (previous, item) => {
    await previous;
    await work(item);
  }, Promise.resolve());
}
