import "server-only";
import { type BrandSiteWhereInput, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { LISTED_COURSE } from "../academy/listed-course";
import { SETUP_PATH } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";

export type SetupMail = {
  company: string;
  /** `ready`: its courses are written. `waiting`: a day later, it still isn't live. */
  kind: "ready" | "waiting";
  /** The company's main language, which its owners read. */
  locale: string;
  organizationId: string;
  owners: string[];
  /** Opens the step they were on, on any device. */
  url: string;
};

const IN_SETUP = {
  claimedAt: { not: null },
  removedAt: null,
  state: { in: ["draft", "found"] },
} as const satisfies BrandSiteWhereInput;

const SENT_AT = { ready: "academyMailedAt", waiting: "setupRemindedAt" } as const;

/**
 * Takes the mail before it's sent, so however many runs look, each company gets one of a kind. Who
 * gets it is read first: a run cut off in between leaves it for the next one.
 */
async function claimMail({
  kind,
  now,
  where,
}: Pick<SetupMail, "kind"> & { now: Date; where: BrandSiteWhereInput }): Promise<SetupMail[]> {
  const unsent = { [SENT_AT[kind]]: null };

  const owed = await prisma.brandSite.findMany({
    include: {
      organization: {
        select: {
          members: { select: { user: { select: { email: true } } }, where: { role: "owner" } },
          name: true,
          slug: true,
        },
      },
    },
    where: { AND: [IN_SETUP, unsent, where] },
  });

  const claimed = await prisma.brandSite.updateManyAndReturn({
    data: { [SENT_AT[kind]]: now },
    select: { id: true },
    where: { ...unsent, id: { in: owed.map((site) => site.id) } },
  });

  const mine = new Set(claimed.map((site) => site.id));

  return owed
    .filter((site) => mine.has(site.id))
    .map(({ languages, organization: { members, name, slug }, organizationId }) => ({
      company: name,
      kind,
      locale: languages[0] ?? DEFAULT_LOCALE,
      organizationId,
      owners: members.map(({ user }) => user.email),
      url: siteUrl({ path: SETUP_PATH, slug }),
    }));
}

/**
 * Internal workflow bridge. An academy with courses to look over, for its owners: one that was just
 * written, or for the daily sweep any whose mail nobody got.
 */
export function claimReadyMail(organizationId?: string, now = new Date()): Promise<SetupMail[]> {
  return claimMail({
    kind: "ready",
    now,
    where: {
      organization: { courses: { some: { academyCourse: LISTED_COURSE } } },
      organizationId,
      state: "draft",
    },
  });
}

/** Internal workflow bridge for the daily sweep: companies left halfway, a day after their last step. */
export function claimWaitingMail(now = new Date()): Promise<SetupMail[]> {
  const before = new Date(now.getTime() - MS_PER_DAY);

  return claimMail({
    kind: "waiting",
    now,
    where: {
      OR: [{ academyMailedAt: null }, { academyMailedAt: { lt: before } }],
      claimedAt: { lt: before },
    },
  });
}

/** Internal workflow bridge. A mail nobody received is sent another time. */
export async function returnSetupMail({
  kind,
  organizationId,
}: Pick<SetupMail, "kind" | "organizationId">): Promise<void> {
  await prisma.brandSite.updateMany({ data: { [SENT_AT[kind]]: null }, where: { organizationId } });
}
