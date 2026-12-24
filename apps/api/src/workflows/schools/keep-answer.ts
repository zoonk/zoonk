/**
 * Every answer a run paid for goes through this under a name of its own, so a run that takes over reads it
 * instead of asking again.
 */
export type KeepAnswer = <T>(name: string, ask: () => Promise<T>) => Promise<T>;

/** For work that ends with its run. */
export const askEachTime: KeepAnswer = (_name, ask) => ask();
