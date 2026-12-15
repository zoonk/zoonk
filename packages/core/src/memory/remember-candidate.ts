import "server-only";
import { gateMemoryFact } from "@zoonk/ai/tasks/memory/memory-gate";
import { reconcileMemoryFact } from "@zoonk/ai/tasks/memory/memory-reconcile";
import { isMemoryEnabled } from "./_utils/memory-access";
import { type MemoryCandidate } from "./_utils/memory-candidates";
import { toMemoryFactView } from "./_utils/memory-fact-view";
import {
  type NewMemoryFact,
  addMemoryFact,
  removeMemoryFact,
  replaceMemoryFact,
} from "./_utils/memory-writes";
import {
  type ReconcileTarget,
  findRelatedMemoryFacts,
  findRepeatedFact,
} from "./_utils/related-memory-facts";
import { type MemoryChange, type MemorySource } from "./memory-contract";

export type CandidateContext = {
  goalId?: string;
  language: string;
  provenance: NewMemoryFact["provenance"];
  source: MemorySource;
  userId: string;
};

export type MemoryGate = { sensitive: boolean };

function memoryAnalytics({ goalId, userId }: CandidateContext) {
  return { contentScope: "personal" as const, distinctId: userId, goalId };
}

type CandidateInput = { candidate: MemoryCandidate; context: CandidateContext };

/** Null when the candidate isn't worth keeping; a model failure throws. */
export async function gateMemoryCandidate({
  candidate,
  context,
}: CandidateInput): Promise<MemoryGate | null> {
  if (candidate.intent === "forget") {
    return { sensitive: false };
  }

  const verdict = await gateMemoryFact({ analytics: memoryAnalytics(context), candidate });
  return verdict.decision === "keep" ? { sensitive: verdict.sensitive } : null;
}

type SaveInput = CandidateInput & { gate: MemoryGate; remainingIds?: string[] };

type Decision =
  | { action: "add" }
  | { action: "remove" | "replace"; target: ReconcileTarget }
  | { remainingIds: string[] }
  | null;

async function decide({ candidate, context, remainingIds }: SaveInput): Promise<Decision> {
  const { userId } = context;

  if (!(await isMemoryEnabled(userId))) {
    return null;
  }

  const now = new Date();
  const forget = candidate.intent === "forget";

  if (!remainingIds) {
    const repeat = await findRepeatedFact({ now, statement: candidate.statement, userId });

    if (repeat) {
      return forget ? { action: "remove", target: repeat } : null;
    }
  }

  const page = await findRelatedMemoryFacts({
    language: context.language,
    now,
    remainingIds,
    statement: candidate.statement,
    userId,
  });

  const run = await reconcileMemoryFact({
    analytics: memoryAnalytics(context),
    existing: page.facts,
    fact: candidate,
  });

  const decision = run?.decision;

  if (decision?.action === "replace" || decision?.action === "remove") {
    const target = page.facts[decision.index];
    return target ? { action: decision.action, target } : null;
  }

  if (!forget && decision?.action === "ignore") {
    return null;
  }

  if (page.remainingIds.length > 0) {
    return { remainingIds: page.remainingIds };
  }

  return forget ? null : { action: "add" };
}

/** One model call per step. Only a match or the last batch can cause a write. */
export async function saveMemoryCandidate(
  input: SaveInput,
): Promise<MemoryChange | { remainingIds: string[] } | null> {
  const decision = await decide(input);

  if (!decision || "remainingIds" in decision) {
    return decision;
  }

  const { candidate, context, gate } = input;
  const { provenance, source, userId } = context;

  if (decision.action === "remove") {
    const removed = await removeMemoryFact({
      by: source,
      expectedStatement: decision.target.statement,
      factId: decision.target.id,
      userId,
    });

    return removed ? { action: "removed", fact: null, previous: toMemoryFactView(removed) } : null;
  }

  const fact: NewMemoryFact = {
    category: candidate.category,
    confidence: candidate.confidence,
    expiresAt: candidate.expiresAt,
    origin: candidate.origin,
    provenance,
    sensitive: gate.sensitive,
    source,
    statement: candidate.statement,
  };

  if (decision.action === "add") {
    const added = await addMemoryFact({ fact, userId });
    return added ? { action: "added", fact: toMemoryFactView(added), previous: null } : null;
  }

  const replaced = await replaceMemoryFact({
    expectedStatement: decision.target.statement,
    fact,
    previousId: decision.target.id,
    userId,
  });

  return replaced
    ? {
        action: "replaced",
        fact: toMemoryFactView(replaced.fact),
        previous: toMemoryFactView(replaced.previous),
      }
    : null;
}

async function rememberInBatches(input: SaveInput): Promise<MemoryChange | null> {
  const result = await saveMemoryCandidate(input);

  return result && "remainingIds" in result
    ? rememberInBatches({ ...input, remainingIds: result.remainingIds })
    : result;
}

export async function rememberCandidate(input: CandidateInput): Promise<MemoryChange | null> {
  const gate = await gateMemoryCandidate(input);
  return gate ? rememberInBatches({ ...input, gate }) : null;
}
