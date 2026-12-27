import "server-only";
import { db, eq, matching, tables } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { findLiveSubscription } from "../billing/live-subscription";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";

export type NewOwnerMail = {
  company: string;
  email: string;
  hasPlan: boolean;
  /** The company's main language, which its owners read. */
  locale: string;
  memberId: string;
  /** Its bill when it has a plan, or its dashboard. */
  url: string;
};

async function writeOwedMail(): Promise<NewOwnerMail[]> {
  const members = await db.query.members.findMany({
    columns: { id: true, organizationId: true },
    where: {
      organization: { brandSite: { removedAt: { isNull: true } } },
      ownerMailOwedAt: { isNotNull: true },
      role: "owner",
    },
    with: {
      organization: {
        columns: { name: true, slug: true },
        with: { brandSite: { columns: { languages: true } } },
      },
      user: { columns: { email: true } },
    },
  });

  return Promise.all(
    members.map(async ({ id, organization, organizationId, user }) => {
      const { brandSite, name, slug } = organization;
      const hasPlan = (await findLiveSubscription(organizationId)) !== null;

      return {
        company: name,
        email: user.email,
        hasPlan,
        locale: brandSite?.languages[0] ?? DEFAULT_LOCALE,
        memberId: id,
        url: siteUrl({ path: hasPlan ? DASHBOARD_PATHS.billing : DASHBOARD_PATHS.home, slug }),
      };
    }),
  );
}

/**
 * Internal workflow bridge. Takes the mail before it's sent, so each new owner gets one however many
 * runs look, and only once all of it is read, so a read that fails leaves it for the next run. A mail
 * nobody received goes back with `returnNewOwnerMail`.
 */
export async function claimNewOwnerMail(): Promise<NewOwnerMail[]> {
  const mails = await writeOwedMail();

  if (mails.length === 0) {
    return [];
  }

  const claimed = await db
    .update(tables.members)
    .set({ ownerMailOwedAt: null })
    .where(
      matching.members({
        id: { in: mails.map(({ memberId }) => memberId) },
        ownerMailOwedAt: { isNotNull: true },
      }),
    )
    .returning({ id: tables.members.id });

  const mine = new Set(claimed.map(({ id }) => id));
  return mails.filter(({ memberId }) => mine.has(memberId));
}

/** Internal workflow bridge. */
export async function returnNewOwnerMail(memberId: string): Promise<void> {
  await db
    .update(tables.members)
    .set({ ownerMailOwedAt: new Date() })
    .where(eq(tables.members.id, memberId));
}
