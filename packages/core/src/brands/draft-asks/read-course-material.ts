import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { type BrandDocumentProblem } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { loadDocumentPages } from "../documents/load-document-pages";
import { listSections } from "../material/order-pages";
import { MATERIAL_LIMITS } from "./contract";

const documentIdsSchema = z.array(uuidSchema()).min(1).max(MATERIAL_LIMITS.documents);

export type MaterialSection = {
  address: string;
  documentId: string;
  lessons: number;
  title: string;
};

export type CourseMaterialAnswer =
  | BrandRefusal
  | { status: "invalid" }
  /** `pages` are the ones read so far. */
  | { pages: number; status: "reading" }
  | { problem: BrandDocumentProblem; status: "failed"; title: string }
  /** `sections` are the courses a site holds, to pick from. None when it's all one. */
  | { pages: number; sections: MaterialSection[]; status: "ready" };

/** Whether what someone gave for a course is read yet, and the courses in it. No model reads it. */
export async function readCourseMaterial({
  documentIds: sent,
  organizationId: asked,
}: {
  documentIds: unknown;
  organizationId?: string;
}): Promise<CourseMaterialAnswer> {
  const reader = await getBrandReader(asked);

  if (reader.status !== "ready") {
    return reader;
  }

  const { data: documentIds } = documentIdsSchema.safeParse(sent);

  if (!documentIds) {
    return { status: "invalid" };
  }

  const { organizationId } = reader;

  const documents = await db.query.brandDocuments.findMany({
    columns: { id: true, problem: true, state: true, title: true },
    where: {
      archivedAt: { isNull: true },
      audience: "public",
      id: { in: documentIds },
      organizationId,
    },
  });

  if (documents.length < new Set(documentIds).size) {
    return { status: "notFound" };
  }

  const failed = documents.find(({ state }) => state === "failed");

  if (failed) {
    return { problem: failed.problem ?? "notFound", status: "failed", title: failed.title };
  }

  if (documents.some(({ state }) => state !== "ready")) {
    const pages = await db.$count(
      tables.brandDocumentSources,
      matching.brandDocumentSources({ documentId: { in: documentIds } }),
    );

    return { pages, status: "reading" };
  }

  const read = await loadDocumentPages({ documentIds, organizationId });

  return {
    pages: read.reduce((sum, { pages }) => sum + pages.length, 0),
    sections: read.flatMap(({ base, documentId, pages }) =>
      base
        ? listSections({ base, pages }).map(({ address, pageIds, title }) => ({
            address,
            documentId,
            lessons: pageIds.length,
            title,
          }))
        : [],
    ),
    status: "ready",
  };
}
