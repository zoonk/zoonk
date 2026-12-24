import "server-only";
import { found, prisma } from "@zoonk/db";
import { z } from "zod";
import { defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";

/**
 * Lets the team's AI tools read and suggest changes to what only the team sees, or stops them. That
 * text then reaches the company behind each tool, so an owner decides it. Every tool follows it from
 * its next request.
 */
export const setToolsSeeTeam = defineBrandAction({
  input: z.strictObject({ allowed: z.boolean() }),
  read: (_actor, { allowed }) =>
    Promise.resolve({ details: { allowed }, status: "ready" as const }),
  returnPath: DASHBOARD_PATHS.aiTools,
  role: "owner",
  async run({ organizationId }, { allowed }) {
    await found(
      prisma.orm.public.BrandSite.where({ organizationId }).updateAll({ toolsSeeTeam: allowed }),
    );

    return { status: "done" };
  },
});
