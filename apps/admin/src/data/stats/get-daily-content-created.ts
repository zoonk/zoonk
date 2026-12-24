import "server-only";
import { toDailyContentRows } from "@/data/stats/_utils/content-created";
import { getLibraryContentCreatedSql } from "@/data/stats/_utils/library-content-created-sql";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { queryRows } from "@zoonk/db";

export async function getDailyContentCreated(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await queryRows(
    getLibraryContentCreatedSql({ ...getZonedRange({ end, start, timeZone }), timeZone }),
    { count: "pg/int8@1", date: "zoonk/day@1", type: "pg/text@1" },
  );

  return toDailyContentRows(rows);
}
