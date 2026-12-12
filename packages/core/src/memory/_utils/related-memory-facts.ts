import "server-only";
import { type MemoryFact, type TransactionClient, prisma } from "@zoonk/db";
import { isSameStatement } from "./memory-candidates";
import { currentFactsWhere } from "./memory-fact-view";

const RECONCILE_BATCH_SIZE = 8;
const REPEAT_PAGE_SIZE = 100;

export type ReconcileTarget = Pick<MemoryFact, "id" | "statement">;

type Scope = { before?: string; now: Date; userId: string };

function where({ before, now, userId }: Scope) {
  return { ...currentFactsWhere({ now, userId }), ...(before && { id: { lt: before } }) };
}

export async function findRepeatedFact(
  input: Scope & { statement: string; client?: TransactionClient },
): Promise<ReconcileTarget | null> {
  const facts = await (input.client ?? prisma).memoryFact.findMany({
    orderBy: { id: "desc" },
    select: { id: true, statement: true },
    take: REPEAT_PAGE_SIZE,
    where: where(input),
  });

  const match = facts.find((fact) => isSameStatement(fact.statement, input.statement));

  const last = facts.at(-1);

  if (match || !last || facts.length < REPEAT_PAGE_SIZE) {
    return match ?? null;
  }

  return findRepeatedFact({ ...input, before: last.id });
}

export async function findRelatedMemoryFacts(scope: Scope) {
  const rows = await prisma.memoryFact.findMany({
    orderBy: { id: "desc" },
    select: { category: true, id: true, statement: true },
    take: RECONCILE_BATCH_SIZE + 1,
    where: where(scope),
  });

  const facts = rows.slice(0, RECONCILE_BATCH_SIZE);
  return { before: rows.length > facts.length ? facts.at(-1)?.id : undefined, facts };
}
