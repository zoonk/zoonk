import { AsyncLocalStorage } from "node:async_hooks";
import { type LanguageModelMiddleware } from "ai";

type WrapGenerate = NonNullable<LanguageModelMiddleware["wrapGenerate"]>;
type Call = Parameters<WrapGenerate>[0];

export type HeldCall = { modelId: string; params: Call["params"] };
export type BatchedAnswer = Awaited<ReturnType<Call["doGenerate"]>>;

type Turn =
  | { answer: BatchedAnswer; kind: "read" }
  | { held: { call: HeldCall | null }; kind: "hold" };

const turn = new AsyncLocalStorage<Turn>();

/** Runs a task up to its model call, and gives back the call instead of making it. */
export async function holdCall<T>(
  ask: () => Promise<T>,
): Promise<{ answer: T } | { call: HeldCall }> {
  const held: { call: HeldCall | null } = { call: null };

  try {
    const answer = await turn.run({ held, kind: "hold" }, ask);
    return { answer };
  } catch (error) {
    if (held.call) {
      return { call: held.call };
    }

    throw error;
  }
}

/** Runs the same task again with what the batch answered to its call. */
export function answerCall<T>(answer: BatchedAnswer, ask: () => Promise<T>): Promise<T> {
  return turn.run({ answer, kind: "read" }, ask);
}

/** Goes before the middleware that records a call, since a held one isn't made yet. */
export const holdCallMiddleware: LanguageModelMiddleware = {
  wrapGenerate: async ({ doGenerate, model, params }) => {
    const current = turn.getStore();

    if (current?.kind !== "hold") {
      return doGenerate();
    }

    current.held.call = { modelId: model.modelId, params };
    throw new Error("Held for a batch");
  },
};

/** Goes after it, so a batch's answer is recorded and priced like any other. */
export const answerCallMiddleware: LanguageModelMiddleware = {
  wrapGenerate: async ({ doGenerate }) => {
    const current = turn.getStore();
    return current?.kind === "read" ? current.answer : doGenerate();
  },
};
