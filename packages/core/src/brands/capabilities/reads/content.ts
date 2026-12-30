import "server-only";
import { type Filter, db } from "@zoonk/db";
import {
  BrandDocumentAudience,
  BrandDocumentOrigin,
  BrandDocumentTopic,
  BrandOpeningStatus,
  OpeningEmployment,
  OpeningPayPeriod,
  OpeningSection,
  OpeningWorkMode,
} from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { documentsSeenBy } from "../../_utils/team-only";
import { countSources } from "../../documents/_utils/count-sources";
import { countPreparing } from "../../openings/_utils/count-preparing";
import { toOwnSections } from "../../openings/_utils/line-rows";
import { PRODUCT_ORDER } from "../../products/product-order";
import { readFindings } from "../../websites/findings";
import { listOwnWebsites } from "../../websites/own-websites";
import { nextPageSchema, pageSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";

const archivedInput = z
  .boolean()
  .default(false)
  .meta({ description: "true: the ones the company archived, which can be restored" });

const listInput = z.strictObject({ archived: archivedInput, page: pageSchema });

function whereArchived(archived: boolean) {
  return {
    archivedAt: archived ? { isNotNull: true } : { isNull: true },
  } satisfies Filter<"products">;
}

const useWordsSchema = z.object({ line: z.string().nullable(), title: z.string() });

const useSchema = z.object({
  id: uuidSchema().meta({ description: "The ProductUse id" }),
  topicId: uuidSchema()
    .nullable()
    .meta({ description: "The BrandTopic whose courses about this product teach it" }),
  words: z.record(z.string(), useWordsSchema),
});

const saidSchema = z.object({ about: z.string().nullable(), line: z.string() });
const productWordsSchema = z.record(z.string(), saidSchema);

export const listProducts = defineCapability({
  command: "products",
  description:
    "The company's products in its page's order, with the ids other tools take, what the page says of each and what people do with it.",
  effect: "read",
  input: listInput,
  name: "list_products",
  open: true,
  output: z.object({
    nextPage: nextPageSchema,
    products: z.array(
      z.object({
        customersKnow: z
          .string()
          .nullable()
          .meta({
            description:
              "What its customers already have and can do, which new lessons start from. null when they start from zero",
          }),
        description: z.string(),
        id: uuidSchema(),
        name: z.string(),
        uses: z
          .array(useSchema)
          .meta({ description: "What people do with it, by language, in its page's order" }),
        website: z.string(),
        words: productWordsSchema.meta({
          description: "What the page says of it, by language: ProductWord",
        }),
      }),
    ),
  }),
  path: "/products",
  role: "member",
  run: async ({ organizationId }, { archived, page }) => {
    const found = await db.query.products.findMany({
      orderBy: PRODUCT_ORDER,
      where: { organizationId, ...whereArchived(archived) },
      ...readPage(page),
      with: { uses: { orderBy: { position: "asc" }, with: { words: true } }, words: true },
    });

    const { nextPage, rows } = toPage(found, page);

    const products = rows.map(({ uses, words, ...product }) => ({
      ...product,
      uses: uses.map((use) => ({
        id: use.id,
        topicId: use.topicId,
        words: Object.fromEntries(
          use.words.map(({ language, line, title }) => [language, { line, title }]),
        ),
      })),
      words: Object.fromEntries(
        words.map(({ about, language, line }) => [language, { about, line }]),
      ),
    }));

    return { data: { nextPage, products }, status: "ok" };
  },
  summary: "Your products",
  title: "Products",
});

const MAX_NAMED_PAGES = 20;

const namedPagesSchema = z
  .array(z.object({ id: uuidSchema(), title: z.string() }))
  .meta({ description: "Its first pages, for a screen's citation" });

const foundProductSchema = z.object({
  key: z.string(),
  lines: z.record(z.string(), z.string()).meta({ description: "What it is, by language" }),
  name: z.string(),
});

const foundSchema = z
  .object({ products: z.array(foundProductSchema), revision: z.string() })
  .nullable()
  .meta({
    description:
      "Products this website offers that the company's page doesn't have yet. Add them with BrandDocument.takeFindings",
  });

export const listSources = defineCapability({
  command: "sources",
  description:
    "The company's websites, and the help pages, folders and files its lessons are written from: who may read each, and what a website offers that isn't on the page yet. Connect another website with BrandDocument.create.",
  effect: "read",
  input: listInput,
  name: "list_sources",
  output: z.object({
    nextPage: nextPageSchema,
    sources: z.array(
      z.object({
        audience: z.enum(BrandDocumentAudience),
        found: foundSchema,
        id: uuidSchema(),
        isMain: z.boolean().meta({ description: "The website the page was made from" }),
        isOwn: z
          .boolean()
          .meta({
            description:
              "A website shown to be the company's. An admin shows it in the dashboard, and until then nothing on it reaches the page",
          }),
        namedPages: namedPagesSchema,
        origin: z.enum(BrandDocumentOrigin),
        pages: z.int(),
        readAt: z.iso.datetime().nullable().meta({ description: "null until it's read" }),
        title: z.string(),
        topic: z.enum(BrandDocumentTopic),
        url: z.string().nullable().meta({ description: "null for a file" }),
      }),
    ),
  }),
  path: "/sources",
  role: "member",
  run: async (actor, { archived, page }) => {
    const [found, { websites }] = await Promise.all([
      db.query.brandDocuments.findMany({
        extras: { pages: countSources },
        orderBy: { id: "desc" },
        where: {
          organizationId: actor.organizationId,
          ...documentsSeenBy(actor),
          ...whereArchived(archived),
        },
        with: {
          sources: {
            columns: {},
            limit: MAX_NAMED_PAGES,
            orderBy: { sourceId: "asc" },
            with: { source: { columns: { id: true, title: true } } },
          },
        },
        ...readPage(page),
      }),
      listOwnWebsites(actor.organizationId),
    ]);

    const own = new Set(websites.map((website) => website.id));
    const { nextPage, rows } = toPage(found, page);

    return {
      data: {
        nextPage,
        sources: rows.map(({ findings, readAt, sources, ...row }) => ({
          ...row,
          found: own.has(row.id) ? readFindings(findings) : null,
          isOwn: own.has(row.id),
          namedPages: sources.map(({ source }) => source),
          readAt: readAt?.toISOString() ?? null,
          // A file's address is its place in our private storage.
          url: row.origin === "upload" ? null : row.url,
        })),
      },
      status: "ok",
    };
  },
  summary: "Your websites, and what your lessons are written from",
  title: "Sources",
});

const openingSchema = z.object({
  applicantsKnow: z
    .string()
    .nullable()
    .meta({
      description:
        "What the job expects applicants to have already, which new lessons start from. null when they start from zero",
    }),
  applyUrl: z.string(),
  closesOn: z.string().nullable().meta({ description: "The last day to apply" }),
  employment: z.enum(OpeningEmployment).nullable(),
  id: uuidSchema(),
  language: z
    .string()
    .nullable()
    .meta({ description: "The one `sections` are in, which the company wrote it in" }),
  pay: z.string().nullable().meta({ description: "In the posting's words" }),
  payCurrency: z.string().nullable(),
  payMax: z.number().nullable(),
  payMin: z.number().nullable(),
  payPeriod: z.enum(OpeningPayPeriod).nullable(),
  place: z.string().nullable(),
  postedOn: z.string().nullable(),
  preparing: z.int().meta({ description: "People who made a plan for it" }),
  productIds: z.array(uuidSchema()),
  requirements: z
    .array(z.object({ id: uuidSchema(), text: z.string() }))
    .meta({
      description:
        "The lines of `asks` and `plus`, with the id an OpeningLine's `setCourses` takes to say which of your courses teach one",
    }),
  sections: z
    .record(z.enum(OpeningSection), z.array(z.string()))
    .meta({
      description:
        "What its page says, line by line, as `set` takes it back. A posting is read within a day of its page changing",
    }),
  status: z.enum(BrandOpeningStatus),
  team: z.string().nullable(),
  title: z.string(),
  workMode: z.enum(OpeningWorkMode).nullable(),
});

export const listOpenings = defineCapability({
  command: "openings",
  description: "The company's job openings, and how many people are preparing for each.",
  effect: "read",
  input: z.strictObject({ page: pageSchema, status: z.enum(BrandOpeningStatus).default("open") }),
  name: "list_openings",
  output: z.object({ nextPage: nextPageSchema, openings: z.array(openingSchema) }),
  path: "/openings",
  role: "member",
  run: async ({ organizationId }, { page, status }) => {
    const found = await db.query.brandOpenings.findMany({
      orderBy: { id: "desc" },
      where: { organizationId, status },
      with: {
        lines: { orderBy: { position: "asc" }, with: { words: true } },
        products: { orderBy: { productId: "asc" } },
      },
      ...readPage(page),
    });

    const { nextPage, rows } = toPage(found, page);
    const preparing = await countPreparing(organizationId);

    return {
      data: {
        nextPage,
        openings: rows.map(({ lines, products, ...row }) => ({
          ...row,
          preparing: preparing.get(row.id) ?? 0,
          productIds: products.map(({ productId }) => productId),
          requirements: lines
            .filter(({ section }) => section === "asks" || section === "plus")
            .flatMap(({ id, words }) =>
              words
                .filter(({ language }) => language === row.language)
                .map(({ text }) => ({ id, text })),
            ),
          sections: toOwnSections({ language: row.language, lines }),
        })),
      },
      status: "ok",
    };
  },
  summary: "Your job openings",
  title: "Job openings",
});
