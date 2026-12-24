import "server-only";
import { prisma } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isActive, readTool } from "../../companies/company-caller";
import { listTeamsForTools } from "../../teams/company/my-companies";
import { brandRoleSchema, readBrandRole } from "../team/roles";

/** @lintignore Knip's production run doesn't see the script that writes the companies' API document from this. */
export const toolCompaniesSchema = z.object({
  companies: z.array(
    z.object({
      id: uuidSchema(),
      name: z.string(),
      product: z
        .enum(["brands", "teams"])
        .meta({ description: "brands: its public page. teams: the courses of its own people" }),
      slug: z.string(),
      yourRole: brandRoleSchema,
    }),
  ),
});

/** What each role of a team is called by a tool, which knows three. */
const TEAMS_ROLES = { learns: "member", owns: "owner", runs: "admin", writes: "member" } as const;

export type ToolCompanies = z.infer<typeof toolCompaniesSchema>;

/** The companies this request's token works for: the one its person picked, or all of them for our command line. */
export async function listToolCompanies(): Promise<
  { status: "unauthorized" } | (ToolCompanies & { status: "ready" })
> {
  const tool = await readTool();
  const user = tool && (await prisma.user.findUnique({ where: { id: tool.userId } }));

  if (!tool || !isActive(user)) {
    return { status: "unauthorized" };
  }

  const members = await prisma.member.findMany({
    include: { organization: { select: { id: true, name: true, slug: true } } },
    orderBy: { organization: { name: "asc" } },
    where: {
      organization: {
        brandSite: { claimedAt: { not: null }, removedAt: null },
        slug: { not: AI_ORG_SLUG },
      },
      userId: tool.userId,
      ...(tool.organizationId && { organizationId: tool.organizationId }),
    },
  });

  const teams = await listTeamsForTools({
    organizationId: tool.organizationId ?? null,
    userId: tool.userId,
  });

  return {
    companies: [
      ...members.flatMap(({ organization, role }) => {
        const yourRole = readBrandRole(role);
        return yourRole ? [{ ...organization, product: "brands" as const, yourRole }] : [];
      }),
      ...teams.map(({ role, ...organization }) => ({
        ...organization,
        product: "teams" as const,
        yourRole: TEAMS_ROLES[role],
      })),
    ],
    status: "ready",
  };
}
