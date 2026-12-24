import "server-only";
import { signInProvenEmail } from "@zoonk/auth/proven-email-session";
import { type TeamsPerson, prisma } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { io } from "next/cache";
import { headers } from "next/headers";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { getTeamsTag } from "../access/run-teams-capability";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { lockCompany } from "../people/_utils/lock-company";
import { openStay } from "../people/stays";
import { findInviter } from "./_utils/find-inviter";
import { readAccount } from "./_utils/read-account";
import { type Waiting, readWhatWaits } from "./_utils/read-what-waits";
import { digestToken } from "./tokens";

/** What an invitation shows whoever opens it. A mail scanner opens links too, so opening it changes nothing. */
export type Invitation =
  | {
      company: { color: string | null; logo: string | null; name: string };
      name: string;
      /** Whose account a press would use, when it isn't the one the invitation went to. */
      signedInAs: string | null;
      status: "ready";
      /** What they find inside, or who asked them in while there's nothing yet. */
      waits: Waiting[];
      who: { by: string | null; team: string | null } | null;
    }
  /** Whoever used it opens it again, as people do with the email that brought them. */
  | { address: string; status: "in" }
  /** Used, late, or never one. The same for all three. */
  | { status: "ended" };

export type UsedInvitation =
  | { address: string; status: "in" }
  | { status: "ended" | "waits" }
  /** Its email already has an account, which only its own sign-in opens. */
  | { status: "signIn" };

async function findInvited(token: string, now: Date) {
  return everyCompanyDb(prisma).teamsPerson.findFirst({
    include: {
      company: { select: { address: true, color: true } },
      groups: {
        include: { group: { select: { name: true } } },
        orderBy: [{ joinedOn: "asc" }, { groupId: "asc" }],
        take: 1,
      },
    },
    where: {
      approvedAt: { not: null },
      company: { closedAt: null },
      inviteDigest: digestToken(token),
      inviteEndsAt: { gt: now },
      inviteUsedAt: null,
      leftOn: null,
      userId: null,
    },
  });
}

type Invited = NonNullable<Awaited<ReturnType<typeof findInvited>>>;

/** The company of whoever is signed in, when this is the invitation they came in with. */
async function findOwn(token: string): Promise<string | null> {
  const account = await readAccount();

  const person = account
    ? await everyCompanyDb(prisma).teamsPerson.findFirst({
        include: { company: { select: { address: true } } },
        where: { inviteDigest: digestToken(token), leftOn: null, userId: account.id },
      })
    : null;

  return person?.company.address ?? null;
}

/** Who asked them in and to which team, by the invitation we sent. */
async function findWho({ groups, id: personId, organizationId }: Invited) {
  const db = systemDb(prisma, organizationId);

  const sent = await db.teamsMessage.findFirst({
    orderBy: { createdAt: "desc" },
    where: { kind: "invite", personId },
  });

  return {
    by: await findInviter(db, { about: sent?.about ?? "", invitedId: personId }),
    team: groups[0]?.group.name ?? null,
  };
}

export async function readInvitation(token: string): Promise<Invitation> {
  await io();
  const person = await findInvited(token, new Date());

  if (!person) {
    const address = await findOwn(token);
    return address ? { address, status: "in" } : { status: "ended" };
  }

  const [account, waits, { logo, name }] = await Promise.all([
    readAccount(),
    readWhatWaits(systemDb(prisma, person.organizationId), person),
    prisma.organization.findUniqueOrThrow({
      select: { logo: true, name: true },
      where: { id: person.organizationId },
    }),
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
 * The account an invitation goes to: whoever is signed in, or a new one for its email. An email that has an account
 * already signs in with its own code, so a forwarded invitation never opens what somebody keeps on zoonk.com.
 */
async function findUserId(person: Pick<TeamsPerson, "email" | "name">): Promise<string | null> {
  const account = await readAccount();

  if (account) {
    return account.id;
  }

  const { email, name } = person;

  if (!email || (await prisma.user.count({ where: { email } })) > 0) {
    return null;
  }

  const sessionId = await signInProvenEmail({ email, headers: await headers() });

  const { userId } = await prisma.session.findUniqueOrThrow({
    select: { userId: true },
    where: { id: sessionId },
  });

  await prisma.user.updateMany({ data: { name }, where: { id: userId, name: "" } });
  return userId;
}

/** Lets one person in, once, by a press. They read what the page was in, unless whoever brought them said. */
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

  const { company, id: personId, organizationId } = invited;

  const used = await prisma.$transaction<UsedInvitation>(async (tx) => {
    const now = new Date();
    await lockCompany(tx, organizationId);

    const db = systemDb(tx, organizationId);
    const mine = await db.teamsPerson.findFirst({ where: { leftOn: null, userId } });

    if (mine) {
      return { address: company.address, status: "in" };
    }

    const { count } = await db.teamsPerson.updateMany({
      data: { inviteUsedAt: now, language: invited.language ?? locale, userId },
      where: {
        id: personId,
        inviteDigest: digestToken(token),
        inviteEndsAt: { gt: now },
        inviteUsedAt: null,
        leftOn: null,
        userId: null,
      },
    });

    if (count === 0) {
      return { status: "ended" };
    }

    const opened = await openStay(tx, { now, organizationId, personId });
    return opened === "opened" ? { address: company.address, status: "in" } : { status: "waits" };
  });

  revalidateCacheTags([getTeamsTag(organizationId), getUserSessionCacheTag(userId)]);
  return used;
}
