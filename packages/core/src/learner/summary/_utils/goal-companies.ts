import "server-only";
import { type Goal, and, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { findPauseEnd } from "../../../brands/billing/_utils/pause-end";
import { getAllowanceCacheTag, siteTag } from "../../../cache/tags";
import { type LearnerSummaryCompany } from "../learner-summary-contract";

/** The company of each goal started with one, by goal. Reads nothing for a learner without any. */
export async function loadGoalCompanies({
  goals,
  now,
  userId,
}: {
  goals: readonly Goal[];
  now: Date;
  userId: string;
}): Promise<Map<string, LearnerSummaryCompany>> {
  const theirs = goals.flatMap(({ id, organizationId, status }) =>
    organizationId && status !== "archived" ? [{ goalId: id, organizationId }] : [],
  );

  if (theirs.length === 0) {
    return new Map();
  }

  const organizationIds = [...new Set(theirs.map((goal) => goal.organizationId))];
  cacheTag(getAllowanceCacheTag(userId), ...organizationIds.map((id) => siteTag(id)));

  const organizations = await prisma.orm.public.Organization.where((row) =>
    and(
      row.brandSite.some((entry) => entry.removedAt.isNull()),
      row.id.in(organizationIds),
    ),
  )
    .select("id", "logo", "name", "slug")
    .include("brandSite", (brandSite) => brandSite.select("color"))
    .all();

  const byId = new Map(organizations.map((organization) => [organization.id, organization]));

  const entries = await Promise.all(
    theirs.map(async ({ goalId, organizationId }) => {
      const company = byId.get(organizationId);

      if (!company) {
        return [];
      }

      const { brandSite, logo, name, slug } = company;
      const backAt = await findPauseEnd({ goalId, now, organizationId, userId });
      const lessonsBackAt = backAt?.getTime() ?? null;
      const color = brandSite?.color ?? null;

      return [[goalId, { color, lessonsBackAt, logo, name, slug }] as const];
    }),
  );

  return new Map(entries.flat());
}
