import "server-only";
import { prisma } from "@zoonk/db";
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
    await prisma.brandSite.update({ data: { toolsSeeTeam: allowed }, where: { organizationId } });

    return { status: "done" };
  },
});
