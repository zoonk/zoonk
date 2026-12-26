import { type Filter, type TeamsLink, foundRow, tables } from "@zoonk/db";
import "server-only";
import { addDays } from "@zoonk/utils/calendar-day";
import { type CompanyDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { refuse } from "../../access/teams-answer";
import { digestToken, newToken } from "../tokens";

type Made = Pick<TeamsLink, "kind" | "madeById"> &
  Partial<Pick<TeamsLink, "groupId" | "maxPeople">> & { shows?: object };

/** Until its day, while nobody stopped it and whoever made it still works there. */
export const openLink = (now: Date) =>
  ({
    endsAt: { gt: now },
    madeBy: { leftOn: { isNull: true } },
    stoppedAt: { isNull: true },
  }) satisfies Filter<"teamsLinks">;

/** Its token is told once, here, and only its digest is kept. */
export async function makeLink(
  db: CompanyDb,
  { days, now, ...link }: Made & { days: number; now: Date },
): Promise<{ endsAt: Date; id: string; token: string }> {
  const token = newToken();

  const { endsAt, id } = foundRow(
    await db
      .insert(tables.teamsLinks)
      .values({ ...link, digest: digestToken(token), endsAt: addDays(now, days) })
      .returning(),
  );

  return { endsAt, id, token };
}

export async function stopLink(
  db: CompanyDb,
  { kind, linkId, now }: Pick<TeamsLink, "kind"> & { linkId: string; now: Date },
) {
  const count =
    (
      await db
        .update(tables.teamsLinks)
        .set({ stoppedAt: now })
        .where(matching.teamsLinks({ id: linkId, kind, stoppedAt: { isNull: true } }))
    ).rowCount ?? 0;

  return count === 0
    ? refuse("stopped")
    : { aboutId: linkId, after: null, before: null, output: { id: linkId } };
}
