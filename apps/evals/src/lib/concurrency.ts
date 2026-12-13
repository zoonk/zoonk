type IndexedResult<TResult> = { index: number; result: PromiseSettledResult<TResult> };

function settle<TResult>(promise: Promise<TResult>): Promise<PromiseSettledResult<TResult>> {
  return promise.then(
    (value): PromiseFulfilledResult<TResult> => ({ status: "fulfilled", value }),
    (error: unknown): PromiseRejectedResult => ({ reason: error, status: "rejected" }),
  );
}

export async function settleWithConcurrency<TItem, TResult>({
  concurrency,
  items,
  run,
}: {
  concurrency: number;
  items: readonly TItem[];
  run: (item: TItem) => Promise<TResult>;
}): Promise<PromiseSettledResult<TResult>[]> {
  const queue = items.map((item, index) => ({ index, item }));

  async function drain(): Promise<IndexedResult<TResult>[]> {
    const next = queue.shift();

    if (!next) {
      return [];
    }

    const result = await settle(run(next.item));
    return [{ index: next.index, result }, ...(await drain())];
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => drain());
  const drained = await Promise.all(workers);

  return drained
    .flat()
    .toSorted((a, b) => a.index - b.index)
    .map((entry) => entry.result);
}

export function runInOrder<T>(
  items: readonly T[],
  work: (item: T) => Promise<void>,
): Promise<void> {
  return items.reduce(async (previous, item) => {
    await previous;
    await work(item);
  }, Promise.resolve());
}

/**
 * Saves after every item, so a stopped run keeps what it paid for. A save that fails stops new
 * items from starting, since their results couldn't be kept, and the run fails with that error
 * once the items in flight settle.
 */
export async function settleWithCheckpoints<TItem, TResult>({
  concurrency,
  items,
  run,
  save,
}: {
  concurrency: number;
  items: readonly TItem[];
  run: (item: TItem) => Promise<TResult>;
  save: () => Promise<void>;
}): Promise<PromiseSettledResult<TResult>[]> {
  const failure: { error?: Error } = {};
  let saving = Promise.resolve();

  const checkpoint = () => {
    saving = saving.then(save).catch((error: unknown) => {
      failure.error ??=
        error instanceof Error
          ? error
          : new Error("Saving the run's progress failed.", { cause: error });
    });

    return saving;
  };

  const results = await settleWithConcurrency({
    concurrency,
    items,
    run: async (item) => {
      if (failure.error) {
        throw new Error("Not started: saving the run's progress failed.");
      }

      try {
        return await run(item);
      } finally {
        await checkpoint();
      }
    },
  });

  if (failure.error) {
    throw failure.error;
  }

  return results;
}
