import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { getDisputedTakeForAdmin } from "@zoonk/core/spoken-takes/disputed-takes-admin";

/** Null for a take that's gone (deleted or past its 90 days) or one the session can't read. */
export const getDisputedRecording = cacheAdminData(async (id: string) => {
  const result = await getDisputedTakeForAdmin(id);
  return result.status === "ready" ? result.take : null;
});

export type DisputedRecording = NonNullable<Awaited<ReturnType<typeof getDisputedRecording>>>;
