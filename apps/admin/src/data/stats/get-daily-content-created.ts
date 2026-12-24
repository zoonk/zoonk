import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { toDailyContentRows } from "@/data/stats/_utils/content-created";
import { getLibraryContentCreatedSql } from "@/data/stats/_utils/library-content-created-sql";
import { getZonedRange } from "@/lib/zoned-range";
import { queryRows } from "@zoonk/db";

export const getDailyContentCreated = cacheAdminData(
  async (start: Date, end: Date, timeZone: string) => {
    const rows = await queryRows(
      getLibraryContentCreatedSql({ ...getZonedRange({ end, start, timeZone }), timeZone }),
      { count: "pg/int8@1", date: "zoonk/day@1", type: "pg/text@1" },
    );

    return toDailyContentRows(rows);
  },
);
