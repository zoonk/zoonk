import "server-only";
import { signInProvenEmail } from "@zoonk/auth/proven-email-session";
import {
  type TeamsPerson,
  type TransactionClient,
  asc,
  db,
  desc,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { io } from "next/cache";
import { headers } from "next/headers";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { matching } from "../access/matching";
import { getTeamsTag } from "../access/run-teams-capability";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { oweMessage, sendSoon } from "../messages/owe-message";
import { readToday } from "../people/_utils/read-today";
import { isClosedOnceSettled } from "../people/keep-owned";
import { type DrawnFace } from "../people/person-look-contract";
import { type Entering, enterPlace } from "./_utils/enter-place";
import { findInviter } from "./_utils/find-inviter";
import { readAccount } from "./_utils/read-account";
import { type Waiting, readWhatWaits } from "./_utils/read-what-waits";
import { type Joined, toJoined } from "./ask-to-join";
import { digestToken } from "./tokens";

const MOST_SHOWN = 3;

/** Once a day, whoever holds the old one, and only to the email the company has. */
const ASKED_FOR = "asked";

type Accepted = Extract<Joined, { status: "in" | "waits" }>;

/** A mail scanner opens links too, so opening it changes nothing. */
export type Invitation =
  | {
      company: { color: string | null; logo: string | null; name: string };
      name: string;
      /** For whoever logged in with another email than the one it's for, which alone opens it. */
      otherAccount: { isFor: string; signedInAs: string } | null;
      status: "ready";
      /** Their first day, while it's ahead: nothing opens before it. */
      startsOn: Date | null;
      waits: Waiting[];
      who: { by: string | null; team: string | null } | null;
    }
  | Accepted
  /** One we sent somebody. `isNewer`: a newer one ended it. `isIn`: they came in, with this one or another. */
  | { isIn: boolean; isNewer: boolean; status: "old" }
  /** Never one, or for somebody who isn't expected anymore. */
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

/** Whose it was, whatever ended it. One that went to an email put right since is nobody's (`inviteNewEmails`). */
async function findOld(client: TransactionClient, token: string) {
  const message = await everyCompanyDb(client).query.teamsMessages.findFirst({
    where: {
      inviteDigest: digestToken(token),
      person: {
        approvedAt: { isNotNull: true },
        company: { closedAt: { isNull: true } },
        leftOn: { isNull: true },
      },
    },
    with: { person: true },
  });

  return message?.person ?? null;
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

/** `language` is the page's, which its courses are named in where they have it. */
export async function readInvitation(token: string, language?: string): Promise<Invitation> {
  await io();
  const person = await findInvited(token, new Date());

  if (!person) {
    const [own, old] = await Promise.all([findOwn(token), findOld(db, token)]);

    if (own || !old) {
      return own ?? { status: "ended" };
    }

    return {
      isIn: old.userId !== null,
      isNewer: old.inviteDigest !== digestToken(token),
      status: "old",
    };
  }

  const [account, waits, { logo, name }] = await Promise.all([
    readAccount(),
    readWhatWaits(
      { client: systemDb(db, person.organizationId), tx: db },
      { ...person, language: language ?? person.language },
    ),
    db.query.organizations
      .findFirst({ columns: { logo: true, name: true }, where: { id: person.organizationId } })
      .then(foundRow),
  ]);

  const { firstDay } = person;
  const { today } = await readToday(systemDb(db, person.organizationId), new Date());

  return {
    company: { color: person.company.color, logo, name },
    name: person.name,
    otherAccount:
      account && account.email !== person.email
        ? { isFor: person.email, signedInAs: account.email }
        : null,
    startsOn: firstDay && firstDay > today ? firstDay : null,
    status: "ready",
    waits: waits.slice(0, MOST_SHOWN),
    who: waits.length > 0 ? null : await findWho(person),
  };
}

/**
 * Whoever is logged in with its email, or a new account for it: whoever holds its key read it there. Null for anybody
 * else's account. An email that has one already signs in with its own code, so a forwarded invitation never opens what
 * somebody keeps on zoonk.com.
 */
async function findAccount({
  email,
  name,
}: Pick<TeamsPerson, "email" | "name">): Promise<Entering | null> {
  const account = await readAccount();

  if (account) {
    return account.email === email ? account : null;
  }

  if ((await db.$count(tables.users, eq(tables.users.email, email))) > 0) {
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

  return { email, id: userId };
}

/** Once, by a press. They read what the page was in, unless whoever brought them said. */
export async function acceptInvitation(
  token: string,
  locale: SupportedLocale,
  face: DrawnFace | null = null,
): Promise<UsedInvitation> {
  const invited = await findInvited(token, new Date());

  if (!invited) {
    return (await findOwn(token)) ?? { status: "ended" };
  }

  const account = await findAccount(invited);

  if (!account) {
    return { status: "signIn" };
  }

  const { id, organizationId } = invited;

  const used = await db.transaction(async (tx): Promise<UsedInvitation> => {
    if (await isClosedOnceSettled(tx, organizationId)) {
      return { status: "ended" };
    }

    const now = new Date();
    // By its email, so somebody taken out or put right while they pressed isn't found.
    const opened = await enterPlace(tx, { account, locale, now, organizationId });

    if (!opened) {
      return { status: "ended" };
    }

    await systemDb(tx, organizationId)
      .update(tables.teamsPeople)
      .set({ inviteUsedAt: now, ...(face && { drawnFace: face }) })
      .where(matching.teamsPeople({ id, inviteUsedAt: { isNull: true }, userId: account.id }));

    return toJoined(tx, { opened, organizationId });
  });

  revalidateCacheTags([getTeamsTag(organizationId), getUserSessionCacheTag(account.id)]);
  return used;
}

/** For whoever opens one that ended. False when they're in or aren't expected anymore. */
export async function sendNewInvitation(token: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const person = await findOld(tx, token);

    if (!person || person.userId) {
      return false;
    }

    const { id: personId, organizationId } = person;

    const owner = await systemDb(tx, organizationId).query.teamsPeople.findFirst({
      columns: { userId: true },
      where: { leftOn: { isNull: true }, role: "owns", userId: { isNotNull: true } },
    });

    await oweMessage(tx, { about: ASKED_FOR, atAnyHour: true, kind: "invite", personId });

    if (owner?.userId) {
      await sendSoon(tx, { organizationId, userId: owner.userId });
    }

    return true;
  });
}
