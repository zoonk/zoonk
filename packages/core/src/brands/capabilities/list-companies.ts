import "server-only";
import { db } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isActive, readTool } from "../../companies/company-caller";
import { type CompanyProduct } from "../../companies/get-company-editor";
import { listTeamsForTools } from "../../teams/company/my-companies";
import { brandRoleSchema, readBrandRole } from "../team/roles";

export const COMPANY_PRODUCTS = ["brands", "teams"] as const;

/** @lintignore Knip's production run doesn't see the script that writes the companies' API document from this. */
export const toolCompaniesSchema = z.object({
  companies: z.array(
    z.object({
      id: uuidSchema(),
      name: z.string(),
      product: z
        .enum(COMPANY_PRODUCTS)
        .meta({ description: "brands: its public page. teams: the courses of its own people" }),
      slug: z.string(),
      yourRole: brandRoleSchema,
    }),
  ),
});

/** What each role of a team is called by a tool, which knows three. */
const TEAMS_ROLES = { learns: "member", owns: "owner", runs: "admin", writes: "member" } as const;

type ToolCompanies = z.infer<typeof toolCompaniesSchema>;
type Listed = ToolCompanies["companies"][number];
/** `organizationId`: the company the tool was connected to, or null for every one of theirs. */
type Asked = { organizationId: string | null; userId: string };

async function listPages({ organizationId, userId }: Asked): Promise<Listed[]> {
  const members = await db.query.members.findMany({
    orderBy: { organization: { name: "asc" } },
    where: {
      organization: {
        brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } },
        slug: { ne: AI_ORG_SLUG },
      },
      userId,
      ...(organizationId && { organizationId }),
    },
    with: { organization: { columns: { id: true, name: true, slug: true } } },
  });

  return members.flatMap(({ organization, role }) => {
    const yourRole = readBrandRole(role);
    return yourRole ? [{ ...organization, product: "brands" as const, yourRole }] : [];
  });
}

async function listTeams(asked: Asked): Promise<Listed[]> {
  const teams = await listTeamsForTools(asked);

  return teams.map(({ role, ...organization }) => ({
    ...organization,
    product: "teams" as const,
    yourRole: TEAMS_ROLES[role],
  }));
}

const LISTS = { brands: listPages, teams: listTeams } as const satisfies Record<
  CompanyProduct,
  (asked: Asked) => Promise<Listed[]>
>;

/**
 * The companies of one product that this request's token works for: the one its person picked, or all of them for our
 * command line. One that doesn't ask for teams gets pages alone: a tool from before Teams stops when its person's only
 * page has a second company beside it.
 */
export async function listToolCompanies({
  product,
}: {
  product: CompanyProduct;
}): Promise<{ status: "unauthorized" } | (ToolCompanies & { status: "ready" })> {
  const tool = await readTool();
  const user = tool && (await db.query.users.findFirst({ where: { id: tool.userId } }));

  if (!tool || !isActive(user)) {
    return { status: "unauthorized" };
  }

  const asked = { organizationId: tool.organizationId ?? null, userId: tool.userId };
  return { companies: await LISTS[product](asked), status: "ready" };
}
