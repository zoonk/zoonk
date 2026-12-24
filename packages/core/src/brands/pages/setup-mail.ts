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

/** Takes the mail before it's sent, so however many runs look, each company gets one of a kind. */
async function claimMail({
  kind,
  now,
  where,
}: Pick<SetupMail, "kind"> & { now: Date; where: BrandSiteWhereInput }): Promise<SetupMail[]> {
  const claimed = await prisma.brandSite.updateManyAndReturn({
    data: { [SENT_AT[kind]]: now },
    where: { AND: [IN_SETUP, { [SENT_AT[kind]]: null }, where] },
  });

  const companies = await prisma.organization.findMany({
    select: {
      id: true,
      members: { select: { user: { select: { email: true } } }, where: { role: "owner" } },
      name: true,
      slug: true,
    },
    where: { id: { in: claimed.map(({ organizationId }) => organizationId) } },
  });

  return companies.map(({ id, members, name, slug }) => ({
    company: name,
    kind,
    locale:
      claimed.find(({ organizationId }) => organizationId === id)?.languages[0] ?? DEFAULT_LOCALE,
    organizationId: id,
    owners: members.map(({ user }) => user.email),
    url: siteUrl({ path: SETUP_PATH, slug }),
  }));
}

/** Internal workflow bridge. An academy whose first courses were just written, for its owners. */
export function claimReadyMail(organizationId: string, now = new Date()): Promise<SetupMail[]> {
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
