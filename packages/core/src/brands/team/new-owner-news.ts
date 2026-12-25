import "server-only";
import { db } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { findBrandSubscription } from "../sites/subscription";

export type NewOwnerNews = {
  company: string;
  email: string;
  hasPlan: boolean;
  /** The company's main language, which its owners read. */
  locale: string;
  /** Its bill when it has a plan, or its dashboard. */
  url: string;
};

/** Internal workflow bridge. Null when they don't own the page anymore. */
export async function findNewOwnerNews({
  organizationId,
  userId,
}: {
  organizationId: string;
  userId: string;
}): Promise<NewOwnerNews | null> {
  const member = await db.query.members.findFirst({
    columns: {},
    where: {
      organization: { brandSite: { removedAt: { isNull: true } } },
      organizationId,
      role: "owner",
      userId,
    },
    with: {
      organization: {
        columns: { name: true, slug: true },
        with: { brandSite: { columns: { languages: true } } },
      },
      user: { columns: { email: true } },
    },
  });

  if (!member) {
    return null;
  }

  const { organization, user } = member;
  const hasPlan = (await findBrandSubscription({ now: new Date(), organizationId })) !== null;

  return {
    company: organization.name,
    email: user.email,
    hasPlan,
    locale: organization.brandSite?.languages[0] ?? DEFAULT_LOCALE,
    url: siteUrl({
      path: hasPlan ? DASHBOARD_PATHS.billing : DASHBOARD_PATHS.home,
      slug: organization.slug,
    }),
  };
}
