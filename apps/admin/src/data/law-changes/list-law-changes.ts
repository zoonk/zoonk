import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { listLawChanges } from "@zoonk/core/requirements/pages/law-pages";

export async function getLawChanges() {
  "use cache: private";
  await requireAdminRouteAccess();

  const result = await listLawChanges({ now: new Date() });
  return result.status === "ready" ? result.changes : [];
}
