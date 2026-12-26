import { type CallAnswer, type CallTurn, takeCallTurn } from "@zoonk/ai/batched-call";
import {
  type KeptAt,
  readKept,
  saveWriting,
} from "@zoonk/core/library/official-units/writing-rows";

async function findKept<T>(at: KeptAt | null): Promise<T | undefined> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the step that asks for this answer keeps something under its name.
  return at ? ((await readKept(at)) as T | undefined) : undefined;
}

async function keep(at: KeptAt | null, answer: unknown): Promise<void> {
  if (at) {
    await saveWriting({ ids: at.ids, part: { [at.name]: answer } });
  }
}

/** Asks and keeps the answer, inside one step. What was kept there before is read, and nobody pays again. */
export async function payOnce<T>(at: KeptAt | null, ask: () => Promise<T>): Promise<T> {
  const kept = await findKept<T>(at);

  if (kept !== undefined) {
    return kept;
  }

  const answer = await ask();
  await keep(at, answer);
  return answer;
}

/** The same for a call that may go in a batch, which is only paid once it answers. */
export async function payTurnOnce<T>(
  at: KeptAt | null,
  call: { ask: () => Promise<T>; key: string; turn: CallTurn },
): Promise<CallAnswer<T>> {
  const kept = await findKept<T>(at);

  if (kept !== undefined) {
    return { answer: kept };
  }

  const taken = await takeCallTurn(call);

  if ("answer" in taken) {
    await keep(at, taken.answer);
  }

  return taken;
}
