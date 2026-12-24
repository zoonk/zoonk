import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getDisputedTakeForAdmin } from "@zoonk/core/spoken-takes/disputed-takes-admin";

/** Null for a take that's gone (deleted or past its 90 days) or one the session can't read. */
export async function getDisputedRecording(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const result = await getDisputedTakeForAdmin(id);
  return result.status === "ready" ? result.take : null;
}

export type DisputedRecording = NonNullable<Awaited<ReturnType<typeof getDisputedRecording>>>;
