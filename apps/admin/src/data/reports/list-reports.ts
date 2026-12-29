import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { listOpenReports } from "@zoonk/core/people/safety/staff-reports";

export async function listReports() {
  "use cache: private";
  await requireAdminRouteAccess();

  const result = await listOpenReports();
  return result.status === "ready" ? result : { brands: [], people: [] };
}

type Reports = Awaited<ReturnType<typeof listReports>>;

export type ReportedPerson = Reports["people"][number];
export type ReportedBrand = Reports["brands"][number];
