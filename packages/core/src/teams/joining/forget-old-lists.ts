import "server-only";
import { type Filter, db, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { matching } from "../access/matching";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { UNDO_DAYS } from "./_utils/list-contract";

/** A list's names and emails go once it can't be undone, added or not. Its people stay. */
export async function forgetOldLists({ now }: { now: Date }): Promise<number> {
  const before = addDays(now, -UNDO_DAYS);

  const old = {
    OR: [{ appliedAt: { lt: before } }, { appliedAt: { isNull: true }, createdAt: { lt: before } }],
    kind: "people",
    rows: { isNotNull: true },
  } satisfies Filter<"teamsImports">;

  const companies = await everyCompanyDb(db).$groups(
    tables.teamsImports,
    { by: ["organizationId"] },
    matching.teamsImports(old),
  );

  const forgotten = await Promise.all(
    companies.map(({ organizationId }) =>
      systemDb(db, organizationId)
        .update(tables.teamsImports)
        .set({ made: null, rows: null })
        .where(matching.teamsImports(old)),
    ),
  );

  return forgotten.reduce((total, { rowCount }) => total + (rowCount ?? 0), 0);
}
