import "server-only";
import { prisma } from "@zoonk/db";
import {
  BrandDocumentAudience,
  BrandDocumentOrigin,
  BrandDocumentTopic,
  BrandOpeningStatus,
} from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { documentsSeenBy } from "../../_utils/team-only";
import { countPreparing } from "../../openings/_utils/count-preparing";
import { nextPageSchema, pageSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";

const archivedInput = z
  .boolean()
  .default(false)
  .meta({ description: "true: the ones the company archived, which can be restored" });

const listInput = z.strictObject({ archived: archivedInput, page: pageSchema });

function whereArchived(archived: boolean) {
  return { archivedAt: archived ? { not: null } : null };
}

export const listProducts = defineCapability({
  command: "products",
  description: "The company's products, with the ids other tools take.",
  effect: "read",
  input: listInput,
  name: "list_products",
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
        website: z.string(),
      }),
    ),
  }),
  path: "/products",
  role: "member",
  run: async ({ organizationId }, { archived, page }) => {
    const found = await prisma.product.findMany({
      orderBy: [{ name: "asc" }, { id: "asc" }],
      where: { organizationId, ...whereArchived(archived) },
      ...readPage(page),
    });

    const { nextPage, rows } = toPage(found, page);
    return { data: { nextPage, products: rows }, status: "ok" };
  },
  summary: "Your products",
  title: "Products",
});

const MAX_NAMED_PAGES = 20;

const namedPagesSchema = z
  .array(z.object({ id: uuidSchema(), title: z.string() }))
  .meta({ description: "Its first pages, for a screen's citation" });

export const listDocuments = defineCapability({
  command: "documents",
  description:
    "The help pages, folders and files the company's lessons are written from, and who may read each.",
  effect: "read",
  input: listInput,
  name: "list_documents",
  output: z.object({
    documents: z.array(
      z.object({
        audience: z.enum(BrandDocumentAudience),
        id: uuidSchema(),
        origin: z.enum(BrandDocumentOrigin),
        pages: z.int(),
        readAt: z.iso.datetime().nullable().meta({ description: "null until it's read" }),
        sources: namedPagesSchema,
        title: z.string(),
        topic: z.enum(BrandDocumentTopic),
        url: z.string().nullable().meta({ description: "null for a file" }),
      }),
    ),
    nextPage: nextPageSchema,
  }),
  path: "/documents",
  role: "member",
  run: async (actor, { archived, page }) => {
    const found = await prisma.brandDocument.findMany({
      include: {
        _count: { select: { sources: true } },
        sources: {
          orderBy: { sourceId: "asc" },
          select: { source: { select: { id: true, title: true } } },
          take: MAX_NAMED_PAGES,
        },
      },
      orderBy: { id: "desc" },
      where: {
        organizationId: actor.organizationId,
        ...documentsSeenBy(actor),
        ...whereArchived(archived),
      },
      ...readPage(page),
    });

    const { nextPage, rows } = toPage(found, page);

    return {
      data: {
        documents: rows.map(({ _count, readAt, sources, ...row }) => ({
          ...row,
          pages: _count.sources,
          readAt: readAt?.toISOString() ?? null,
          sources: sources.map(({ source }) => source),
          // A file's address is its place in our private storage.
          url: row.origin === "upload" ? null : row.url,
        })),
        nextPage,
      },
      status: "ok",
    };
  },
  summary: "What your lessons are written from",
  title: "Documents",
});

export const listOpenings = defineCapability({
  command: "openings",
  description: "The company's job openings, and how many people are preparing for each.",
  effect: "read",
  input: z.strictObject({ page: pageSchema, status: z.enum(BrandOpeningStatus).default("open") }),
  name: "list_openings",
  output: z.object({
    nextPage: nextPageSchema,
    openings: z.array(
      z.object({
        applicantsKnow: z
          .string()
          .nullable()
          .meta({
            description:
              "What the job expects applicants to have already, which new lessons start from. null when they start from zero",
          }),
        applyUrl: z.string(),
        id: uuidSchema(),
        place: z.string().nullable(),
        preparing: z.int().meta({ description: "People who made a plan for it" }),
        status: z.enum(BrandOpeningStatus),
        team: z.string().nullable(),
        title: z.string(),
      }),
    ),
  }),
  path: "/openings",
  role: "member",
  run: async ({ organizationId }, { page, status }) => {
    const found = await prisma.brandOpening.findMany({
      orderBy: { id: "desc" },
      where: { organizationId, status },
      ...readPage(page),
    });

    const { nextPage, rows } = toPage(found, page);
    const preparing = await countPreparing(organizationId);

    return {
      data: {
        nextPage,
        openings: rows.map((row) => ({ ...row, preparing: preparing.get(row.id) ?? 0 })),
      },
      status: "ok",
    };
  },
  summary: "Your job openings",
  title: "Job openings",
});
