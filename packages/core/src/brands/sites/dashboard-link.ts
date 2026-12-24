import "server-only";
import { prisma } from "@zoonk/db";
import { getLearnerSession } from "../../users/get-session";
import { DASHBOARD_PATHS } from "./dashboard-paths";
import { siteUrl } from "./site-url";

/**
 * Where someone on the company's team manages it, or null for anyone else. A company's own domain
 * has no dashboard, so its link goes to the zoonk.app one. The dashboard checks membership itself.
 */
export async function getDashboardHref(slug: string): Promise<string | null> {
  const learner = await getLearnerSession();

  if (!learner?.site || learner.user.isAnonymous) {
    return null;
  }

  const member = await prisma.orm.public.Member.where({
    organizationId: learner.site.organizationId,
    userId: learner.user.id,
  })
    .select("id")
    .first();

  if (!member) {
    return null;
  }

  return learner.site.custom ? siteUrl({ path: DASHBOARD_PATHS.home, slug }) : DASHBOARD_PATHS.home;
}
