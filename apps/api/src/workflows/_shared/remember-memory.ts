import {
  type proposeOnboardingMemory,
  rememberMemoryCandidate,
} from "@zoonk/core/memory/memory-follow-ups";
import { type MemoryGate, gateMemoryCandidate } from "@zoonk/core/memory/remember-candidate";

export type ProposedMemory = NonNullable<Awaited<ReturnType<typeof proposeOnboardingMemory>>>;

type CandidateInput = Parameters<typeof gateMemoryCandidate>[0];

async function gateMemoryCandidateStep(input: CandidateInput): Promise<MemoryGate | null> {
  "use step";
  return gateMemoryCandidate(input);
}

async function rememberMemoryCandidateStep(
  input: Parameters<typeof rememberMemoryCandidate>[0],
): Promise<string[] | null> {
  "use step";
  const result = await rememberMemoryCandidate(input);
  return result && "remainingIds" in result ? result.remainingIds : null;
}

async function rememberInBatches(
  input: Parameters<typeof rememberMemoryCandidate>[0],
): Promise<void> {
  const remainingIds = await rememberMemoryCandidateStep(input);

  if (remainingIds) {
    await rememberInBatches({ ...input, remainingIds });
  }
}

async function rememberCandidate(input: CandidateInput): Promise<void> {
  const gate = await gateMemoryCandidateStep(input);

  if (gate) {
    await rememberInBatches({ ...input, gate });
  }
}

/** Each candidate sees what the one before it changed. */
export async function rememberProposedMemory(proposed: ProposedMemory | null): Promise<void> {
  if (!proposed) {
    return;
  }

  await proposed.candidates.reduce<Promise<void>>(
    (previous, candidate) =>
      previous.then(() => rememberCandidate({ candidate, context: proposed.context })),
    Promise.resolve(),
  );
}
