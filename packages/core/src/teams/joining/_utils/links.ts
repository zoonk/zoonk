import "server-only";
import { type TeamsRow } from "@zoonk/db/teams-models";
import { addDays } from "@zoonk/utils/calendar-day";
import { type CompanyDb } from "../../access/company-db";
import { refuse } from "../../access/teams-answer";
import { digestToken, newToken } from "../tokens";

type TeamsLink = TeamsRow<"TeamsLink">;

type Made = Pick<TeamsLink, "kind" | "madeById"> &
  Partial<Pick<TeamsLink, "groupId" | "maxPeople">> & { shows?: object };

/** Its token is told once, here, and only its digest is kept. */
export async function makeLink(
  db: CompanyDb,
  { days, now, ...link }: Made & { days: number; now: Date },
): Promise<{ endsAt: Date; id: string; token: string }> {
  const token = newToken();

  const { endsAt, id } = await db.teamsLink.create({
    data: { ...link, digest: digestToken(token), endsAt: addDays(now, days) },
  });

  return { endsAt, id, token };
}

export async function stopLink(
  db: CompanyDb,
  { kind, linkId, now }: Pick<TeamsLink, "kind"> & { linkId: string; now: Date },
) {
  const { count } = await db.teamsLink.updateMany({
    data: { stoppedAt: now },
    where: { id: linkId, kind, stoppedAt: null },
  });

  return count === 0
    ? refuse("stopped")
    : { aboutId: linkId, after: null, before: null, output: { id: linkId } };
}
