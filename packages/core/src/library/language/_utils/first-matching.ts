/** The first of several answers that matches, as soon as it's in; null once none of them does. */
export function firstMatching<T>(
  pending: readonly Promise<T>[],
  matches: (answer: T) => boolean,
): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const checked = pending.map(async (answering) => {
      const answer = await answering;

      if (matches(answer)) {
        resolve(answer);
      }
    });

    Promise.all(checked).then(() => resolve(null), reject);
  });
}
