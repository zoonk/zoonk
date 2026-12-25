import "server-only";
import { type Filter, db, eq, matching, tables } from "@zoonk/db";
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
  claimedAt: { isNotNull: true },
  removedAt: { isNull: true },
  state: { in: ["draft", "found"] },
} satisfies Filter<"brandSites">;

const UNSENT = {
  ready: { academyMailedAt: { isNull: true } },
  waiting: { setupRemindedAt: { isNull: true } },
} satisfies Record<SetupMail["kind"], Filter<"brandSites">>;

function sentAt(kind: SetupMail["kind"], at: Date | null) {
  return kind === "ready" ? { academyMailedAt: at } : { setupRemindedAt: at };
}

/**
 * Takes the mail before it's sent, so however many runs look, each company gets one of a kind. Who
 * gets it is read first: a run cut off in between leaves it for the next one.
 */
async function claimMail({
  kind,
  now,
  where,
}: Pick<SetupMail, "kind"> & { now: Date; where: Filter<"brandSites"> }): Promise<SetupMail[]> {
  const owed = await db.query.brandSites.findMany({
    where: { AND: [IN_SETUP, UNSENT[kind], where] },
    with: {
      organization: {
        columns: { name: true, slug: true },
        with: {
          members: {
            columns: {},
            where: { role: "owner" },
            with: { user: { columns: { email: true } } },
          },
        },
      },
    },
  });

  const claimed = await db
    .update(tables.brandSites)
    .set(sentAt(kind, now))
    .where(matching.brandSites({ ...UNSENT[kind], id: { in: owed.map((site) => site.id) } }))
    .returning({ id: tables.brandSites.id });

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
      organization: { courses: { academyCourse: LISTED_COURSE } },
      ...(organizationId && { organizationId }),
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
      OR: [{ academyMailedAt: { isNull: true } }, { academyMailedAt: { lt: before } }],
      claimedAt: { lt: before },
    },
  });
}

/** Internal workflow bridge. A mail nobody received is sent another time. */
export async function returnSetupMail({
  kind,
  organizationId,
}: Pick<SetupMail, "kind" | "organizationId">): Promise<void> {
  await db
    .update(tables.brandSites)
    .set(sentAt(kind, null))
    .where(eq(tables.brandSites.organizationId, organizationId));
}
