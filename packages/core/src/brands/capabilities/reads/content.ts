import "server-only";
import { prisma } from "@zoonk/db";
import {
  BrandDocumentAudience,
  BrandDocumentOrigin,
  BrandDocumentTopic,
  BrandOpeningStatus,
} from "@zoonk/db/enums";
import { z } from "zod";
import { afterSchema, nextSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";

const archivedInput = z
  .boolean()
  .default(false)
  .meta({ description: "true: the ones the company archived, which can be restored" });

const listInput = z.strictObject({ after: afterSchema, archived: archivedInput });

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
    next: nextSchema,
    products: z.array(
      z.object({ description: z.string(), id: z.uuid(), name: z.string(), website: z.string() }),
    ),
  }),
  path: "/products",
  role: "member",
  run: async ({ organizationId }, { after, archived }) => {
    const found = await prisma.product.findMany({
      orderBy: [{ name: "asc" }, { id: "asc" }],
      where: { organizationId, ...whereArchived(archived) },
      ...readPage(after),
    });

    const { next, rows } = toPage(found, after);
    return { data: { next, products: rows }, status: "ok" };
  },
  title: "Products",
});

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
        id: z.uuid(),
        origin: z.enum(BrandDocumentOrigin),
        pages: z.int(),
        readAt: z.iso.datetime().nullable().meta({ description: "null until it's read" }),
        title: z.string(),
        topic: z.enum(BrandDocumentTopic),
        url: z.string().nullable(),
      }),
    ),
    next: nextSchema,
  }),
  path: "/documents",
  role: "member",
  run: async ({ organizationId }, { after, archived }) => {
    const found = await prisma.brandDocument.findMany({
      include: { _count: { select: { sources: true } } },
      orderBy: { id: "desc" },
      where: { organizationId, ...whereArchived(archived) },
      ...readPage(after),
    });

    const { next, rows } = toPage(found, after);

    return {
      data: {
        documents: rows.map(({ _count, readAt, ...row }) => ({
          ...row,
          pages: _count.sources,
          readAt: readAt?.toISOString() ?? null,
        })),
        next,
      },
      status: "ok",
    };
  },
  title: "Documents",
});

export const listOpenings = defineCapability({
  command: "openings",
  description: "The company's job openings, and how many people are preparing for each.",
  effect: "read",
  input: z.strictObject({ after: afterSchema, status: z.enum(BrandOpeningStatus).default("open") }),
  name: "list_openings",
  output: z.object({
    next: nextSchema,
    openings: z.array(
      z.object({
        applyUrl: z.string(),
        id: z.uuid(),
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
  run: async ({ organizationId }, { after, status }) => {
    const found = await prisma.brandOpening.findMany({
      include: { _count: { select: { goals: { where: { organizationId } } } } },
      orderBy: { id: "desc" },
      where: { organizationId, status },
      ...readPage(after),
    });

    const { next, rows } = toPage(found, after);

    return {
      data: {
        next,
        openings: rows.map(({ _count, ...row }) => ({ ...row, preparing: _count.goals })),
      },
      status: "ok",
    };
  },
  title: "Job openings",
});
