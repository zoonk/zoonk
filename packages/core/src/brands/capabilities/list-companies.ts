import "server-only";
import { and, prisma, related } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isActive, readTool } from "../_utils/brand-actor";
import { brandRoleSchema, readBrandRole } from "../team/roles";

/** @lintignore Knip's production run doesn't see the script that writes the companies' API document from this. */
export const toolCompaniesSchema = z.object({
  companies: z.array(
    z.object({ id: uuidSchema(), name: z.string(), slug: z.string(), yourRole: brandRoleSchema }),
  ),
});

export type ToolCompanies = z.infer<typeof toolCompaniesSchema>;

/** The companies this request's token works for: the one its person picked, or all of them for our command line. */
export async function listToolCompanies(): Promise<
  { status: "unauthorized" } | (ToolCompanies & { status: "ready" })
> {
  const tool = await readTool();
  const user = tool && (await prisma.orm.public.User.where({ id: tool.userId }).first());

  if (!tool || !isActive(user)) {
    return { status: "unauthorized" };
  }

  const members = await prisma.orm.public.Member.where({
    userId: tool.userId,
    ...(tool.organizationId && { organizationId: tool.organizationId }),
  })
    .where((member) =>
      member.organization.some((company) =>
        and(
          company.brandSite.some((site) =>
            and(site.claimedAt.isNotNull(), site.removedAt.isNull()),
          ),
          company.slug.neq(AI_ORG_SLUG),
        ),
      ),
    )
    .include("organization", (company) => company.select("id", "name", "slug"))
    .orderBy((member) => member.organization.name.asc())
    .all();

  return {
    companies: members.flatMap(({ organization, role }) => {
      const yourRole = readBrandRole(role);
      return yourRole ? [{ ...related(organization), yourRole }] : [];
    }),
    status: "ready",
  };
}
