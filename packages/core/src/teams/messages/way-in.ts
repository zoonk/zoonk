import { type TeamsMessage, type TeamsPerson, desc, sameAs, tables } from "@zoonk/db";
import "server-only";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { matching } from "../access/matching";
import { type SystemDb } from "../access/system-db";
import { digestToken, newToken } from "../joining/tokens";

const INVITE_DAYS = 14;

/**
 * A key that opens the company with one press, for their email alone. It ends the one before. Null for whoever was
 * taken out, logged in or put right since `person` was read.
 */
export async function makeWayIn(
  db: SystemDb,
  { now, person }: { now: Date; person: Pick<TeamsPerson, "email" | "id"> },
): Promise<string | null> {
  const token = newToken();

  const { rowCount } = await db
    .update(tables.teamsPeople)
    .set({
      inviteDigest: digestToken(token),
      inviteEndsAt: new Date(now.getTime() + INVITE_DAYS * MS_PER_DAY),
      inviteUsedAt: null,
    })
    .where(
      matching.teamsPeople({
        approvedAt: { isNotNull: true },
        email: sameAs(person.email),
        id: person.id,
        leftOn: { isNull: true },
        userId: { isNull: true },
      }),
    );

  return rowCount ? `/i/${token}` : null;
}

export type Turn =
  /** They work there, or their invitation left already and this is news. */
  | { status: "send" }
  /** Their invitation says it, or the message that they're in leads to it. */
  | { status: "drop" }
  /** Somebody's own words, which nothing else says. */
  | { notBefore: Date; status: "wait" };

/**
 * Until somebody is in, one message brings them: the invitation, or that the company opened to them. It says what they
 * were given, so nothing else is sent about it, before or beside it.
 */
export async function findTurnBeforeIn(
  db: SystemDb,
  { message, now, person }: { message: TeamsMessage; now: Date; person: TeamsPerson },
): Promise<Turn> {
  const { id: personId, userId } = person;

  const [stay, invitation] = await Promise.all([
    db.query.teamsStays.findFirst({
      columns: { id: true },
      where: { personId, toDay: { isNull: true } },
    }),
    userId
      ? null
      : db.query.teamsMessages.findFirst({
          orderBy: (row) => [desc(row.createdAt), desc(row.id)],
          where: { kind: "invite", personId },
        }),
  ]);

  const invitedAt = invitation?.sentAt;
  const isNews = invitedAt && (message.words !== null || invitedAt < message.createdAt);

  if (userId ? stay : isNews) {
    return { status: "send" };
  }

  if (!message.words) {
    return { status: "drop" };
  }

  const comesAt = invitedAt ? null : invitation?.notBefore;

  return {
    notBefore: new Date(
      comesAt && comesAt > now ? comesAt.getTime() + MS_PER_MINUTE : now.getTime() + MS_PER_DAY,
    ),
    status: "wait",
  };
}
