import "server-only";
import { signInProvenEmail } from "@zoonk/auth/proven-email-session";
import { type TeamsPerson, asc, db, desc, eq, foundRow, tables } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { io } from "next/cache";
import { headers } from "next/headers";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { matching } from "../access/matching";
import { getTeamsTag } from "../access/run-teams-capability";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { isClosedOnceSettled } from "../people/keep-owned";
import { openStay } from "../people/stays";
import { countEarlier } from "../work/count-earlier";
import { findInviter } from "./_utils/find-inviter";
import { readAccount } from "./_utils/read-account";
import { type Waiting, readWhatWaits } from "./_utils/read-what-waits";
import { type Joined, toJoined } from "./ask-to-join";
import { digestToken } from "./tokens";

type Accepted = Extract<Joined, { status: "in" | "waits" }>;

/** A mail scanner opens links too, so opening it changes nothing. */
export type Invitation =
  | {
      company: { color: string | null; logo: string | null; name: string };
      name: string;
      signedInAs: string | null;
      status: "ready";
      waits: Waiting[];
      who: { by: string | null; team: string | null } | null;
    }
  | Accepted
  /** Used, late, or never one. The same for all three. */
  | { status: "ended" };

export type UsedInvitation = Accepted | { status: "ended" | "signIn" };

async function findInvited(token: string, now: Date) {
  return everyCompanyDb(db)
    .query.teamsPeople.findFirst({
      where: {
        approvedAt: { isNotNull: true },
        company: { closedAt: { isNull: true } },
        inviteDigest: digestToken(token),
        inviteEndsAt: { gt: now },
        inviteUsedAt: { isNull: true },
        leftOn: { isNull: true },
        userId: { isNull: true },
      },
      with: {
        company: { columns: { address: true, color: true } },
        groups: {
          limit: 1,
          orderBy: (row) => [asc(row.joinedOn), asc(row.groupId)],
          with: { group: { columns: { name: true } } },
        },
      },
    })
    .then((row) => row ?? null);
}

type Invited = NonNullable<Awaited<ReturnType<typeof findInvited>>>;

/** Theirs already, though its first day or the plan may still be ahead. */
async function findOwn(token: string): Promise<Accepted | null> {
  const account = await readAccount();

  const person = account
    ? await everyCompanyDb(db).query.teamsPeople.findFirst({
        where: { inviteDigest: digestToken(token), leftOn: { isNull: true }, userId: account.id },
        with: {
          company: { columns: { address: true } },
          stays: {
            columns: { id: true },
            limit: 1,
            orderBy: { id: "asc" },
            where: { toDay: { isNull: true } },
          },
        },
      })
    : null;

  if (!person) {
    return null;
  }

  return person.approvedAt && person.stays.length > 0
    ? { address: person.company.address, status: "in" }
    : { companyId: person.organizationId, status: "waits" };
}

async function findWho({ groups, id: personId, organizationId }: Invited) {
  const client = systemDb(db, organizationId);

  const sent = await client.query.teamsMessages.findFirst({
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: { kind: "invite", personId },
  });

  return {
    by: await findInviter(client, { about: sent?.about ?? "", invitedId: personId }),
    team: groups[0]?.group.name ?? null,
  };
}

export async function readInvitation(token: string): Promise<Invitation> {
  await io();
  const person = await findInvited(token, new Date());

  if (!person) {
    return (await findOwn(token)) ?? { status: "ended" };
  }

  const [account, waits, { logo, name }] = await Promise.all([
    readAccount(),
    readWhatWaits(systemDb(db, person.organizationId), person),
    db.query.organizations
      .findFirst({ columns: { logo: true, name: true }, where: { id: person.organizationId } })
      .then(foundRow),
  ]);

  return {
    company: { color: person.company.color, logo, name },
    name: person.name,
    signedInAs: account && account.email !== person.email?.toLowerCase() ? account.email : null,
    status: "ready",
    waits,
    who: waits.length > 0 ? null : await findWho(person),
  };
}

/**
 * Whoever is signed in, or a new account for its email. An email that has an account already signs in with
 * its own code, so a forwarded invitation never opens what somebody keeps on zoonk.com.
 */
async function findUserId(person: Pick<TeamsPerson, "email" | "name">): Promise<string | null> {
  const account = await readAccount();

  if (account) {
    return account.id;
  }

  const { email, name } = person;

  if (!email || (await db.$count(tables.users, eq(tables.users.email, email))) > 0) {
    return null;
  }

  const sessionId = await signInProvenEmail({ email, headers: await headers() });

  const { userId } = foundRow(
    await db.query.sessions.findFirst({ columns: { userId: true }, where: { id: sessionId } }),
  );

  await db
    .update(tables.users)
    .set({ name })
    .where(matching.users({ id: userId, name: "" }));

  return userId;
}

/** Once, by a press. They read what the page was in, unless whoever brought them said. */
export async function acceptInvitation(
  token: string,
  locale: SupportedLocale,
): Promise<UsedInvitation> {
  const invited = await findInvited(token, new Date());

  if (!invited) {
    return { status: "ended" };
  }

  const userId = await findUserId(invited);

  if (!userId) {
    return { status: "signIn" };
  }

  const { id: personId, organizationId } = invited;

  const used = await db.transaction(async (tx): Promise<UsedInvitation> => {
    if (await isClosedOnceSettled(tx, organizationId)) {
      return { status: "ended" };
    }

    const now = new Date();
    const client = systemDb(tx, organizationId);

    const mine = await client.query.teamsPeople.findFirst({
      where: { leftOn: { isNull: true }, userId },
    });

    if (mine) {
      const opened = await openStay(tx, { now, organizationId, personId: mine.id });
      return toJoined(tx, { opened, organizationId });
    }

    const count =
      (
        await client
          .update(tables.teamsPeople)
          .set({ inviteUsedAt: now, language: invited.language ?? locale, userId })
          .where(
            matching.teamsPeople({
              id: personId,
              inviteDigest: digestToken(token),
              inviteEndsAt: { gt: now },
              inviteUsedAt: { isNull: true },
              leftOn: { isNull: true },
              userId: { isNull: true },
            }),
          )
      ).rowCount ?? 0;

    if (count === 0) {
      return { status: "ended" };
    }

    await countEarlier(tx, { now, organizationId, personId, userId });
    const opened = await openStay(tx, { now, organizationId, personId });
    return toJoined(tx, { opened, organizationId });
  });

  revalidateCacheTags([getTeamsTag(organizationId), getUserSessionCacheTag(userId)]);
  return used;
}
