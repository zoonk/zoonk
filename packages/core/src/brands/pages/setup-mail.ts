import "server-only";
import { type Filter, db, eq, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { SETUP_PATH } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";

export type SetupMail = {
  company: string;
  /** The company's main language, which its owners read. */
  locale: string;
  organizationId: string;
  owners: string[];
  /** Opens the step they were on, on any device. */
  url: string;
};

const UNSENT = { setupRemindedAt: { isNull: true } } satisfies Filter<"brandSites">;

/**
 * Internal workflow bridge for the daily sweep: companies that took their page a day ago and aren't
 * live yet, each once. Taken before it's sent, so however many runs look, nobody gets two; who gets
 * it is read first, so a run cut off in between leaves it for the next one.
 */
export async function claimWaitingMail(now = new Date()): Promise<SetupMail[]> {
  const owed = await db.query.brandSites.findMany({
    where: {
      ...UNSENT,
      claimedAt: { lt: new Date(now.getTime() - MS_PER_DAY) },
      removedAt: { isNull: true },
      state: "draft",
    },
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
    .set({ setupRemindedAt: now })
    .where(matching.brandSites({ ...UNSENT, id: { in: owed.map((site) => site.id) } }))
    .returning({ id: tables.brandSites.id });

  const mine = new Set(claimed.map((site) => site.id));

  return owed
    .filter((site) => mine.has(site.id))
    .map(({ languages, organization: { members, name, slug }, organizationId }) => ({
      company: name,
      locale: languages[0] ?? DEFAULT_LOCALE,
      organizationId,
      owners: members.map(({ user }) => user.email),
      url: siteUrl({ path: SETUP_PATH, slug }),
    }));
}

/** Internal workflow bridge. A mail nobody received is sent another time. */
export async function returnSetupMail({
  organizationId,
}: Pick<SetupMail, "organizationId">): Promise<void> {
  await db
    .update(tables.brandSites)
    .set({ setupRemindedAt: null })
    .where(eq(tables.brandSites.organizationId, organizationId));
}
