/** PostgreSQL takes 65,535 values in one statement, and a row is as many as its columns. */
export const ROWS_A_WRITE = 1000;

/**
 * One write after another. When one of several side by side fails, what the others still send is saved after the
 * transaction they were in has ended.
 */
export async function inTurn<Item>(
  items: Iterable<Item>,
  write: (item: Item) => PromiseLike<unknown>,
): Promise<void> {
  for (const item of items) {
    // oxlint-disable-next-line no-await-in-loop -- The next one starts once this one is done.
    await write(item);
  }
}
