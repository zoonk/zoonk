import { type TeamsMessage, type TeamsPerson, desc, sameAs, tables } from "@zoonk/db";
import "server-only";
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from "@zoonk/utils/date";
import { matching } from "../access/matching";
import { type SystemDb } from "../access/system-db";
import { digestToken, newToken } from "../joining/tokens";

const INVITE_DAYS = 14;

/** What the first one is about, which nobody pressed for by name. */
export const FIRST_INVITATION = "start";

/**
 * A key that opens the company with one press, for their email alone. It ends the one before. Null for whoever was
 * taken out, logged in or put right since `person` was read.
 */
export async function makeWayIn(
  db: SystemDb,
  {
    messageId,
    now,
    person,
  }: { messageId: string; now: Date; person: Pick<TeamsPerson, "email" | "id"> },
): Promise<string | null> {
  const token = newToken();
  const inviteDigest = digestToken(token);

  const { rowCount } = await db
    .update(tables.teamsPeople)
    .set({
      inviteDigest,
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

  if (!rowCount) {
    return null;
  }

  await db
    .update(tables.teamsMessages)
    .set({ inviteDigest })
    .where(matching.teamsMessages({ id: messageId }));

  return `/i/${token}`;
}

/**
 * Two invitations in one minute would end the first as it's opened, so one goes when another left since it was owed, or
 * leaves now in its place.
 */
export async function findNewerInvitation(
  db: SystemDb,
  { message, now }: { message: TeamsMessage; now: Date },
): Promise<boolean> {
  const newer = await db.query.teamsMessages.findFirst({
    columns: { id: true },
    where: {
      OR: [
        { claimedAt: { gte: message.createdAt } },
        { sentAt: { gte: message.createdAt } },
        { createdAt: { gt: message.createdAt }, notBefore: { lte: now }, sentAt: { isNull: true } },
      ],
      id: { ne: message.id },
      kind: "invite",
      personId: message.personId,
    },
  });

  return newer !== undefined;
}

export type Turn =
  /** They work there, or their invitation left already and this is news. */
  | { status: "send" }
  /** Their invitation says it, or the message that they're in leads to it. */
  | { status: "drop" }
  /** Somebody's own words, which nothing else says, or what may be left to say after it. */
  | { notBefore: Date; status: "wait" };

/**
 * Until somebody is in, one message brings them: the invitation, or that the company opened to them. It says what they
 * were given, so nothing else is sent about it, before or beside it. What they're told they have waits for it, and is
 * then whatever it didn't say.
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
  const saysWhatIsLeft = message.words !== null || message.kind === "given";
  const isNews = invitedAt && (saysWhatIsLeft || invitedAt < message.createdAt);

  if (userId ? stay : isNews) {
    return { status: "send" };
  }

  if (!saysWhatIsLeft) {
    return { status: "drop" };
  }

  const comesAt = invitedAt ? null : invitation?.notBefore;
  const later = now.getTime() + (invitation ? MS_PER_HOUR : MS_PER_DAY);

  return {
    notBefore: new Date(comesAt && comesAt > now ? comesAt.getTime() + MS_PER_MINUTE : later),
    status: "wait",
  };
}
