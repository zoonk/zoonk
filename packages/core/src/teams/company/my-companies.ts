import "server-only";
import { type TeamsPerson, asc, db } from "@zoonk/db";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { cacheTag } from "next/cache";
import { getUserSessionCacheTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { isSessionOpen } from "../../users/is-session-open";
import { getTeamsTag } from "../access/run-teams-capability";
import { stillHere } from "../access/still-here";
import { wasTold } from "../joining/_utils/was-told";
import { type DrawnFace, toDrawnFace } from "../people/person-look-contract";
import { getNoticeVersion } from "../settings/notice-version";

export type MyCompany = {
  address: string;
  color: string | null;
  /** The face they picked for themselves there, in place of their account's photo. */
  drawnFace: DrawnFace | null;
  id: string;
  language: SupportedLocale | null;
  hasReadNotice: boolean;
  isClosed: boolean;
  leads: boolean;
  logo: string | null;
  name: string;
  personId: string;
  personName: string;
  role: "learns" | "owns" | "runs" | "writes";
};

/** `yes`: somebody there has to say it. `day`: their first one is ahead. `plan`: the company isn't set up yet. */
type WaitsFor =
  | { day: Date; for: "day" }
  | { for: "plan" }
  /** `isTold`: a message about them left. */
  | { for: "yes"; isTold: boolean };

export type MyCompanies = {
  account: { email: string; image: string | null; name: string };
  companies: MyCompany[];
  /** The ones that can't let them in yet, by nothing but their mark and their name. */
  waiting: {
    color: string | null;
    id: string;
    logo: string | null;
    name: string;
    waitsFor: WaitsFor;
  }[];
};

/** Their first day too, until our job lets them in that morning: the company is set up, for all they know. */
async function whatFor(
  {
    approvedAt,
    createdAt,
    firstDay,
    organizationId,
  }: Pick<TeamsPerson, "approvedAt" | "createdAt" | "firstDay" | "organizationId">,
  timeZone: string,
): Promise<WaitsFor> {
  if (!approvedAt) {
    return { for: "yes", isTold: await wasTold({ askedAt: createdAt, organizationId }) };
  }

  const today = getDateInTimeZone({ date: new Date(), timeZone });
  return firstDay && firstDay >= today ? { day: firstDay, for: "day" } : { for: "plan" };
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

  const [open, people] = await Promise.all([
    isSessionOpen(session.session.id),
    db.query.teamsPeople.findMany({
      where: { ...stillHere(), userId },
      with: {
        company: {
          columns: { address: true, closedAt: true, color: true, noticeLine: true, timeZone: true },
        },
        groups: {
          columns: { groupId: true },
          limit: 1,
          orderBy: (row) => [asc(row.groupId), asc(row.personId)],
          where: { leads: true },
        },
        stays: {
          columns: { id: true },
          limit: 1,
          orderBy: { id: "asc" },
          where: { toDay: { isNull: true } },
        },
      },
    }),
  ]);

  // Each page's read refuses a closed session too, so the frame and the page never disagree.
  if (!open) {
    return null;
  }

  // Somebody else lets them in, takes them out and changes what they are there.
  cacheTag(...people.map(({ organizationId }) => getTeamsTag(organizationId)));

  const looks = await db.query.organizations.findMany({
    columns: { id: true, logo: true, name: true },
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
      .map(
        ({
          company,
          drawnFace,
          groups,
          id: personId,
          language,
          look,
          name: personName,
          noticeHash,
          role,
        }) => ({
          address: company.address,
          color: company.color,
          drawnFace: toDrawnFace(drawnFace),
          hasReadNotice: noticeHash === getNoticeVersion(company.noticeLine),
          id: look.id,
          isClosed: company.closedAt !== null,
          language: language && isValidLocale(language) ? language : null,
          leads: groups.length > 0,
          logo: look.logo,
          name: look.name,
          personId,
          personName,
          role,
        }),
      ),
    waiting: await Promise.all(
      sorted
        .filter((person) => !isIn(person))
        .map(async (person) => ({
          color: person.company.color,
          id: person.look.id,
          logo: person.look.logo,
          name: person.look.name,
          waitsFor: await whatFor(person, person.company.timeZone),
        })),
    ),
  };
}

export async function listTeamsForTools({
  organizationId,
  userId,
}: {
  organizationId: string | null;
  userId: string;
}) {
  const people = await db.query.teamsPeople.findMany({
    where: {
      ...stillHere(),
      approvedAt: { isNotNull: true },
      role: { ne: "learns" },
      stays: { toDay: { isNull: true } },
      userId,
      ...(organizationId && { organizationId }),
    },
    with: { company: { columns: { address: true } } },
  });

  const named = await db.query.organizations.findMany({
    columns: { id: true, name: true },
    orderBy: (row) => [asc(row.name), asc(row.id)],
    where: { id: { in: people.map((person) => person.organizationId) } },
  });

  return named.flatMap((organization) =>
    people
      .filter((person) => person.organizationId === organization.id)
      .map(({ company, role }) => ({ ...organization, role, slug: company.address })),
  );
}
