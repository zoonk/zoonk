import "server-only";
import { type PageRequest, db, eq, matching, tables } from "@zoonk/db";

/** Internal workflow bridge. Null when nothing is owed, such as a second start of a finished run. */
export async function beginPageRequest({
  requestId,
  runId,
}: {
  requestId: string;
  runId: string;
}): Promise<PageRequest | null> {
  const [request] = await db
    .update(tables.pageRequests)
    .set({ owedAt: new Date(), runId })
    .where(matching.pageRequests({ id: requestId, owedAt: { isNotNull: true } }))
    .returning();

  return request ?? null;
}

/**
 * Only the run that holds the request writes its outcome. `owes` keeps it owed while the page is up
 * but a lesson people open it on isn't written, so the daily sweep tries that lesson again.
 */
export async function settlePageRequest({
  courseId,
  owes = false,
  requestId,
  runId,
  state,
}: {
  courseId?: string;
  owes?: boolean;
  requestId: string;
  runId: string;
  state: Exclude<PageRequest["state"], "making">;
}): Promise<void> {
  await db
    .update(tables.pageRequests)
    .set({ ...(courseId && { courseId }), ...(!owes && { owedAt: null }), state })
    .where(matching.pageRequests({ id: requestId, runId }));
}

/** Internal: a request whose run never started has nothing to wait for. */
export async function failPageRequest(requestId: string): Promise<void> {
  await db
    .update(tables.pageRequests)
    .set({ owedAt: null, state: "failed" })
    .where(eq(tables.pageRequests.id, requestId));
}

export async function listOwedPageRequests(): Promise<string[]> {
  const owed = await db.query.pageRequests.findMany({
    columns: { id: true },
    where: { owedAt: { isNotNull: true } },
  });

  return owed.map((request) => request.id);
}
