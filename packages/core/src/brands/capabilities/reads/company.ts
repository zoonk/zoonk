import "server-only";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { withoutTeamOnly } from "../../../content-fixes/_utils/team-only-batches";
import { listCompanyFonts } from "../../look/company-fonts";
import { toCompanyLook } from "../../look/get-company-look";
import { companyLookSchema } from "../../look/look-contract";
import { DASHBOARD_PATHS, GO_LIVE_PATH } from "../../sites/dashboard-paths";
import { siteUrl } from "../../sites/site-url";
import { findBrandSubscription } from "../../sites/subscription";
import { brandRoleSchema } from "../../team/roles";
import { defineCapability } from "../define-capability";
import { fontSchema, toToldFont } from "../fonts";

const links = z.object({
  billing: z.url().meta({ description: "The plan, the monthly limit and invoices" }),
  changes: z.url().meta({ description: "Changes waiting for approval" }),
  domain: z.url().meta({ description: "Use the company's own address" }),
  live: z
    .url()
    .nullable()
    .meta({ description: "Where an owner shows the page to everyone. Null once it's live" }),
  look: z.url().meta({ description: "Where a person changes the page's colors and typefaces" }),
  people: z.url().meta({ description: "Export people" }),
  team: z.url().meta({ description: "Invite people, change roles, remove people" }),
  tools: z.url().meta({ description: "The company's AI tools and what they may see" }),
});

export const getCompany = defineCapability({
  command: "show",
  description:
    "The company this connection works for: its page's address, whether everyone can open it, languages, colors, typefaces, plan and the changes waiting for approval. Start here. Approving, going live, subscribing, canceling, inviting people, the domain and exporting people are done by a person at the addresses in `links`; no tool does them.",
  effect: "read",
  input: z.strictObject({}),
  name: "get_company",
  open: true,
  output: z.object({
    brandSiteId: uuidSchema().meta({
      description: "The BrandSite id, to change look, color or languages",
    }),
    color: z
      .string()
      .nullable()
      .meta({ description: "Behind its initials, while it has no logo. The page's are in look" }),
    description: z.string().nullable(),
    fonts: z
      .array(fontSchema)
      .meta({ description: "The company's own typefaces, for look. attach_font keeps another" }),
    id: uuidSchema().meta({
      description: "The Organization id, to change name, website, description, links",
    }),
    isLive: z
      .boolean()
      .meta({
        description:
          "false: only the company's team can open its page, until an owner shows it to everyone at links.live",
      }),
    languages: z.array(z.string()).meta({ description: "The first is the main one" }),
    links,
    look: companyLookSchema.nullable(),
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
    socialLinks: z
      .array(z.string())
      .nullable()
      .meta({
        description:
          "Its pages on social networks in the order shown, Organization's links. null until Zoonk looks for them",
      }),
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
    const [company, subscription, fonts, waiting] = await Promise.all([
      db.query.organizations
        .findFirst({ where: { id: organizationId }, with: { brandSite: true } })
        .then(foundRow),
      findBrandSubscription({ organizationId }),
      listCompanyFonts({ organizationId }),
      db
        .selectDistinct({ batchId: tables.contentFixes.batchId })
        .from(tables.contentFixes)
        .where(matching.contentFixes({ organizationId, status: "proposed" })),
    ]);

    const seen = await withoutTeamOnly(waiting, { organizationId, seesTeam });

    const link = (path: string) => siteUrl({ path, slug });
    const isLive = company.brandSite?.state === "ready";

    return {
      data: {
        brandSiteId: company.brandSite?.id ?? "",
        color: company.brandSite?.color ?? null,
        description: company.description,
        fonts: fonts.map((font) => toToldFont(font)),
        id: company.id,
        isLive,
        languages: company.brandSite?.languages ?? [],
        links: {
          billing: link(DASHBOARD_PATHS.billing),
          changes: link(DASHBOARD_PATHS.changes),
          domain: link(DASHBOARD_PATHS.domain),
          live: isLive ? null : link(GO_LIVE_PATH),
          look: link(DASHBOARD_PATHS.page),
          people: link(DASHBOARD_PATHS.people),
          team: link(DASHBOARD_PATHS.team),
          tools: link(DASHBOARD_PATHS.aiTools),
        },
        look: toCompanyLook(company.brandSite?.look ?? null),
        name: company.name,
        paysForApplicants: company.brandSite?.paysJobPrep ?? false,
        seesTeamOnly: seesTeam,
        slug,
        socialLinks: company.links,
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

export const getPage = defineCapability({
  command: "page",
  description:
    "The words on the company's page, one entry per language: the line under its name. Its lessons and topics are in get_page_lessons, and what it says of each product in list_products.",
  effect: "read",
  input: z.strictObject({}),
  name: "get_page",
  open: true,
  output: z.object({
    pages: z.array(
      z.object({
        id: uuidSchema().meta({
          description:
            "The BrandPage id, which also puts its courses, topics and products in order",
        }),
        language: z.string(),
        line: z
          .string()
          .nullable()
          .meta({ description: "What the company offers; null until it's written" }),
      }),
    ),
  }),
  path: "/page",
  role: "member",
  run: async ({ organizationId }) => {
    const pages = await db.query.brandPages.findMany({
      orderBy: { language: "asc" },
      where: { organizationId },
    });

    return {
      data: {
        pages: pages.map((page) => ({ id: page.id, language: page.language, line: page.line })),
      },
      status: "ok",
    };
  },
  summary: "The words on your page, by language",
  title: "Page",
});
