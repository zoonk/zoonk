import { type KeptAt } from "@zoonk/core/library/official-units/writing-rows";

/**
 * Every answer a run paid for has a name of its own. The step that pays keeps it there before it ends
 * (`payOnce`), so neither a run that takes over nor a step that runs again asks for it twice.
 */
export type KeepAnswer = <T>(name: string, ask: (at: KeptAt | null) => Promise<T>) => Promise<T>;

/** For work that ends with its run. */
export const askEachTime: KeepAnswer = (_name, ask) => ask(null);
