import "server-only";
import { type TeamsPerson, prisma } from "@zoonk/db";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { cacheTag } from "next/cache";
import { getUserSessionCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { getTeamsTag } from "../access/run-teams-capability";
import { getNoticeVersion } from "../settings/notice-version";

/** A company somebody works at, and what they are there. */
export type MyCompany = {
  /** What its pages carry: `/c/<address>`. */
  address: string;
  /** `#rrggbb`. */
  color: string | null;
  id: string;
  /** What they read there, their lessons and this app alike. Null: whatever the app is in. */
  language: SupportedLocale | null;
  /** They read what it sees of them, as it is today. */
  hasReadNotice: boolean;
  /** It closed its account: everything can be read, and nothing new starts. */
  isClosed: boolean;
  /** They lead at least one team. */
  leads: boolean;
  logo: string | null;
  name: string;
  /** The name they go by there. */
  personName: string;
  role: "learns" | "owns" | "runs" | "writes";
};

/** `yes`: somebody there has to say it. `day`: their first one is ahead. `plan`: the company isn't set up yet. */
type WaitsFor = { day: Date; for: "day" } | { for: "plan" | "yes" };

export type MyCompanies = {
  account: { email: string; image: string | null; name: string };
  /** By name. A company they left isn't here. */
  companies: MyCompany[];
  /** The ones that can't let them in yet, by nothing but their mark and their name. */
  waiting: { color: string | null; logo: string | null; name: string; waitsFor: WaitsFor }[];
};

function whatFor({ approvedAt, firstDay }: Pick<TeamsPerson, "approvedAt" | "firstDay">): WaitsFor {
  if (!approvedAt) {
    return { for: "yes" };
  }

  return firstDay && firstDay > new Date() ? { day: firstDay, for: "day" } : { for: "plan" };
}

/** Null for whoever isn't signed in, a guest included. It decides what a menu shows; each page asks for itself. */
export async function getMyCompanies(): Promise<MyCompanies | null> {
  "use cache: private";

  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return null;
  }

  const { email, id: userId, image, name } = session.user;
  cacheTag(getUserSessionCacheTag(userId));

  const people = await prisma.teamsPerson.findMany({
    include: {
      company: { select: { address: true, closedAt: true, color: true, noticeLine: true } },
      groups: { select: { groupId: true }, take: 1, where: { leads: true } },
      stays: { select: { id: true }, take: 1, where: { toDay: null } },
    },
    where: { leftOn: null, userId },
  });

  // Somebody else lets them in, takes them out and changes what they are there.
  cacheTag(...people.map(({ organizationId }) => getTeamsTag(organizationId)));

  const looks = await prisma.organization.findMany({
    select: { id: true, logo: true, name: true },
    where: { id: { in: people.map(({ organizationId }) => organizationId) } },
  });

  const lookOf = new Map(looks.map((look) => [look.id, look]));

  const mine = people.flatMap((person) => {
    const look = lookOf.get(person.organizationId);
    return look ? [{ ...person, look }] : [];
  });

  const sorted = mine.toSorted((a, b) => a.look.name.localeCompare(b.look.name));
  const isIn = ({ approvedAt, stays }: (typeof mine)[number]) => approvedAt && stays.length > 0;

  return {
    account: { email, image: image ?? null, name },
    companies: sorted
      .filter((person) => isIn(person))
      .map(({ company, groups, language, look, name: personName, noticeHash, role }) => ({
        address: company.address,
        color: company.color,
        hasReadNotice: noticeHash === getNoticeVersion(company.noticeLine),
        id: look.id,
        isClosed: company.closedAt !== null,
        language: language && isValidLocale(language) ? language : null,
        leads: groups.length > 0,
        logo: look.logo,
        name: look.name,
        personName,
        role,
      })),
    waiting: sorted
      .filter((person) => !isIn(person))
      .map((person) => ({
        color: person.company.color,
        logo: person.look.logo,
        name: person.look.name,
        waitsFor: whatFor(person),
      })),
  };
}

/** What somebody may have an AI or a command line do at the companies that train their people there. */
export async function listTeamsForTools({
  organizationId,
  userId,
}: {
  /** The one a tool's connection was made for. Null for every one of theirs. */
  organizationId: string | null;
  userId: string;
}) {
  const people = await prisma.teamsPerson.findMany({
    include: { company: { select: { address: true } } },
    where: {
      approvedAt: { not: null },
      leftOn: null,
      role: { not: "learns" },
      stays: { some: { toDay: null } },
      userId,
      ...(organizationId && { organizationId }),
    },
  });

  const named = await prisma.organization.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    where: { id: { in: people.map((person) => person.organizationId) } },
  });

  return named.flatMap((organization) =>
    people
      .filter((person) => person.organizationId === organization.id)
      .map(({ company, role }) => ({ ...organization, role, slug: company.address })),
  );
}
