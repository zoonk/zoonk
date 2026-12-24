import {
  type BrandDocumentAudience,
  type BrandDocumentOrigin,
  type BrandDocumentTopic,
} from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

/** The most pages of one site or folder we read. A bigger one says how many it has. */
export const MAX_DOCUMENT_PAGES = 1000;

const MAX_ADDRESS = 2000;
const MAX_FILE_NAME = 200;
const MAX_PATHNAME = 500;

/**
 * What a document is for, as the person adding it picks: help with the products for customers, how
 * the company works for people applying, or its team alone.
 */
export const DOCUMENT_USES = {
  culture: { audience: "public", topic: "culture" },
  product: { audience: "public", topic: "product" },
  team: { audience: "team", topic: "product" },
} as const satisfies Record<string, { audience: BrandDocumentAudience; topic: BrandDocumentTopic }>;

export type DocumentUse = keyof typeof DOCUMENT_USES;

const useSchema = z
  .enum(["product", "culture", "team"])
  .meta({ description: "product: help for customers. culture: how we work. team: members only" });

export function toDocumentUse({
  audience,
  topic,
}: {
  audience: BrandDocumentAudience;
  topic: BrandDocumentTopic;
}): DocumentUse {
  return audience === "team" ? "team" : topic;
}

/** An address for customers, which is a website of the company's once it's shown to be. */
export function isWebsite({
  audience,
  origin,
  topic,
}: {
  audience: BrandDocumentAudience;
  origin: BrandDocumentOrigin;
  topic: BrandDocumentTopic;
}): boolean {
  return origin === "site" && toDocumentUse({ audience, topic }) === "product";
}

export const documentAddressSchema = z.strictObject({
  url: z.string().trim().min(1).max(MAX_ADDRESS),
  use: useSchema,
});

export const documentFileSchema = z.strictObject({
  /** The file this one replaces, whose lessons then get a proposal. */
  documentId: uuidSchema().optional(),
  fileName: z.string().trim().min(1).max(MAX_FILE_NAME),
  pathname: z.string().min(1).max(MAX_PATHNAME),
  use: useSchema,
});
