import "server-only";
import { found, prisma } from "@zoonk/db";
import { z } from "zod";
import { defineBrandAction } from "../approvals/define-brand-action";

/**
 * Lets the team's AI tools read and suggest changes to what only the team sees, or stops them. That
 * text then reaches the company behind each tool, so an owner decides it. Every tool follows it from
 * its next request.
 */
export const setToolsSeeTeam = defineBrandAction({
  input: z.strictObject({ allowed: z.boolean() }),
  role: "owner",
  async run({ organizationId }, { allowed }) {
    await found(
      prisma.orm.public.BrandSite.where({ organizationId }).updateAll({ toolsSeeTeam: allowed }),
    );

    return { status: "done" };
  },
});
