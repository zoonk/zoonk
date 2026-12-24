import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { listDisputedTakesForAdmin } from "@zoonk/core/spoken-takes/disputed-takes-admin";
import { type DisputedTakeRow } from "@zoonk/core/spoken-takes/spoken-take-contract";

export type DisputedRecordingView = "labeled" | "unlabeled";

type DisputedRecordingPage = { takes: DisputedTakeRow[]; total: number };

const EMPTY_PAGE: DisputedRecordingPage = { takes: [], total: 0 };

/** The layout's guard already sent anyone who isn't staff away, so a refusal here shows nothing. */
export async function listDisputedRecordings(
  view: DisputedRecordingView,
  page: number,
): Promise<DisputedRecordingPage> {
  "use cache: private";
  await requireAdminRouteAccess();

  const result = await listDisputedTakesForAdmin({ labelState: view, page });
  return result.status === "ready" ? result : EMPTY_PAGE;
}
