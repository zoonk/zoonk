import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { listLawChanges } from "@zoonk/core/requirements/pages/law-pages";

export const getLawChanges = cacheAdminData(async () => {
  const result = await listLawChanges({ now: new Date() });
  return result.status === "ready" ? result.changes : [];
});
