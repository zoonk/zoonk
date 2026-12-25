import "server-only";
import { db } from "@zoonk/db";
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
  const user = tool && (await db.query.users.findFirst({ where: { id: tool.userId } }));

  if (!tool || !isActive(user)) {
    return { status: "unauthorized" };
  }

  const members = await db.query.members.findMany({
    orderBy: { organization: { name: "asc" } },
    where: {
      organization: {
        brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } },
        slug: { ne: AI_ORG_SLUG },
      },
      userId: tool.userId,
      ...(tool.organizationId && { organizationId: tool.organizationId }),
    },
    with: { organization: { columns: { id: true, name: true, slug: true } } },
  });

  return {
    companies: members.flatMap(({ organization, role }) => {
      const yourRole = readBrandRole(role);
      return yourRole ? [{ ...organization, yourRole }] : [];
    }),
    status: "ready",
  };
}
