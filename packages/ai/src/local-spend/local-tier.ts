import { AsyncLocalStorage } from "node:async_hooks";
import { type LanguageModelMiddleware } from "ai";

const productionTier = new AsyncLocalStorage<true>();

/** A latency sample (`eval:run --latency`) measures the learner's wait, so it keeps priority. */
export function runAtProductionTier<T>(work: () => Promise<T>): Promise<T> {
  return productionTier.run(true, work);
}

/**
 * No learner waits on a call from a contributor's machine, so priority (about 1.8 times the
 * standard price) drops to the standard tier. Flex stays where the task chose it: switching a
 * deadline-bound call to flex would let its queue time out and pay for the call again.
 */
export const localTierMiddleware: LanguageModelMiddleware = {
  transformParams: async ({ params }) => {
    const gateway = params.providerOptions?.gateway;

    if (gateway?.serviceTier !== "priority" || productionTier.getStore()) {
      return params;
    }

    const { serviceTier: _priority, ...standard } = gateway;
    return { ...params, providerOptions: { ...params.providerOptions, gateway: standard } };
  },
};
