import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { type ContentCreatedSqlRow, toDailyContentRows } from "@/data/stats/_utils/content-created";
import { getLibraryContentCreatedSql } from "@/data/stats/_utils/library-content-created-sql";
import { getZonedRange } from "@/lib/zoned-range";
import { prisma } from "@zoonk/db";

export const getDailyContentCreated = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const rows = await prisma.$queryRaw<ContentCreatedSqlRow[]>(
      getLibraryContentCreatedSql({ ...getZonedRange({ end, start, timeZone }), timeZone }),
    );

    return toDailyContentRows(rows);
  },
);
