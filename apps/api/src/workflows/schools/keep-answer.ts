import { type KeptAt } from "@zoonk/core/library/official-units/writing-rows";

/**
 * Every answer a run paid for has a name of its own. The step that pays keeps it there before it ends
 * (`payOnce`), so neither a run that takes over nor a step that runs again asks for it twice.
 */
export type KeepAnswer = <T>(name: string, ask: (at: KeptAt | null) => Promise<T>) => Promise<T>;

/** For work that ends with its run. */
export const askEachTime: KeepAnswer = (_name, ask) => ask(null);

/** Reads what an earlier run was told, or asks, and the step that pays keeps the answer on these rows. */
export function keepOn({
  ids,
  saved,
}: {
  ids: readonly string[];
  saved: Record<string, unknown>;
}): KeepAnswer {
  return async <T>(name: string, ask: (at: KeptAt) => Promise<T>): Promise<T> =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only this workflow's steps write what they keep, under this name.
    Object.hasOwn(saved, name) ? (saved[name] as T) : ask({ ids, name });
}
