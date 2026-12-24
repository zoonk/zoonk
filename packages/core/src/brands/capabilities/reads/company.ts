import "server-only";
import { listOf, prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { withoutTeamOnly } from "../../../content-fixes/_utils/team-only-batches";
import { DASHBOARD_PATHS } from "../../sites/dashboard-paths";
import { siteUrl } from "../../sites/site-url";
import { findBrandSubscription } from "../../sites/subscription";
import { brandRoleSchema } from "../../team/roles";
import { defineCapability } from "../define-capability";

const links = z.object({
  billing: z.url().meta({ description: "The plan, the monthly limit and invoices" }),
  changes: z.url().meta({ description: "Changes waiting for approval" }),
  domain: z.url().meta({ description: "Use the company's own address" }),
  people: z.url().meta({ description: "Export people" }),
  team: z.url().meta({ description: "Invite people, change roles, remove people" }),
  tools: z.url().meta({ description: "The company's AI tools and what they may see" }),
});

export const getCompany = defineCapability({
  command: "show",
  description:
    "The company this connection works for: its page's address, languages, color, plan and the changes waiting for approval. Start here. Approving, subscribing, canceling, inviting people, the domain and exporting people are done by a person at the addresses in `links`; no tool does them.",
  effect: "read",
  input: z.strictObject({}),
  name: "get_company",
  open: true,
  output: z.object({
    brandSiteId: uuidSchema().meta({
      description: "The BrandSite id, to change color or languages",
    }),
    color: z.string().nullable(),
    description: z.string().nullable(),
    id: uuidSchema().meta({
      description: "The Organization id, to change name, website, description",
    }),
    languages: z.array(z.string()).meta({ description: "The first is the main one" }),
    links,
    name: z.string(),
    paysForApplicants: z
      .boolean()
      .meta({
        description:
          "true: anyone with an account can prepare for the company's jobs, on the company's bill. false: preparing takes the person's own subscription. prepare_pay_for_applicants asks an owner to turn it on",
      }),
    seesTeamOnly: z
      .boolean()
      .meta({
        description:
          "false: what only the company's team sees is left out of every answer, until an owner allows it at links.tools",
      }),
    slug: z.string(),
    subscribed: z.boolean(),
    url: z.url().meta({ description: "The public page" }),
    waitingChanges: z.int(),
    website: z.string().nullable(),
    yourRole: brandRoleSchema.meta({
      description: "member: read and propose. admin: also approve. owner: also money and team",
    }),
  }),
  path: "",
  role: "member",
  run: async ({ organizationId, role, seesTeam, slug }) => {
    const [company, subscription, waiting] = await Promise.all([
      prisma.orm.public.Organization.where({ id: organizationId })
        .include("brandSite")
        .firstOrThrow(),
      findBrandSubscription({ organizationId }),
      prisma.orm.public.ContentFix.where({ organizationId, status: "proposed" })
        .select("batchId")
        .distinct("batchId")
        .all(),
    ]);

    const seen = await withoutTeamOnly(waiting, { organizationId, seesTeam });

    const link = (path: string) => siteUrl({ path, slug });

    return {
      data: {
        brandSiteId: company.brandSite?.id ?? "",
        color: company.brandSite?.color ?? null,
        description: company.description,
        id: company.id,
        languages: listOf(company.brandSite?.languages ?? null),
        links: {
          billing: link(DASHBOARD_PATHS.billing),
          changes: link(DASHBOARD_PATHS.changes),
          domain: link(DASHBOARD_PATHS.domain),
          people: link(DASHBOARD_PATHS.people),
          team: link(DASHBOARD_PATHS.team),
          tools: link(DASHBOARD_PATHS.aiTools),
        },
        name: company.name,
        paysForApplicants: company.brandSite?.paysJobPrep ?? false,
        seesTeamOnly: seesTeam,
        slug,
        subscribed: subscription !== null,
        url: link("/"),
        waitingChanges: seen.length,
        website: company.website,
        yourRole: role,
      },
      status: "ok",
    };
  },
  summary: "Your company's page, plan and links",
  title: "Company",
});

const productLine = z.object({ line: z.string(), productId: uuidSchema() });

export const getPage = defineCapability({
  command: "page",
  description:
    "The words on the company's page, one entry per language: the question it asks, an example answer, the thing to play with and each product's line.",
  effect: "read",
  input: z.strictObject({}),
  name: "get_page",
  output: z.object({
    pages: z.array(
      z.object({
        example: z.string(),
        explorer: z.json().meta({ description: "The thing to play with; null when it has none" }),
        id: uuidSchema().meta({ description: "The BrandPage id" }),
        language: z.string(),
        productLines: z.array(productLine),
        question: z.string(),
      }),
    ),
  }),
  path: "/page",
  role: "member",
  run: async ({ organizationId }) => {
    const pages = await prisma.orm.public.BrandPage.where({ organizationId })
      .orderBy((row) => row.language.asc())
      .all();

    return {
      data: {
        pages: pages.map((page) => ({
          example: page.example,
          explorer: z.json().parse(page.explorer),
          id: page.id,
          language: page.language,
          productLines: z.array(productLine).parse(page.productLines),
          question: page.question,
        })),
      },
      status: "ok",
    };
  },
  summary: "The words on your page, by language",
  title: "Page",
});
