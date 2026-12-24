import "server-only";
import { type ContentCreatedSqlRow, toDailyContentRows } from "@/data/stats/_utils/content-created";
import { getLibraryContentCreatedSql } from "@/data/stats/_utils/library-content-created-sql";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";

export async function getDailyContentCreated(start: Date, end: Date, timeZone: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await prisma.$queryRaw<ContentCreatedSqlRow[]>(
    getLibraryContentCreatedSql({ ...getZonedRange({ end, start, timeZone }), timeZone }),
  );

  return toDailyContentRows(rows);
}
