import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getExamDaysLookupForAdmin } from "@zoonk/core/library/exams/exam-days-lookup-view";

export async function getExamDaysLookup(examBlueprintId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return getExamDaysLookupForAdmin(examBlueprintId);
}
