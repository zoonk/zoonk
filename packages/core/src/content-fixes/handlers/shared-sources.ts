import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
import { PRIVATE_CONTENT } from "../_utils/resolved-change";
import { idSchema } from "./fix-handler";
import { sharedRowHandler } from "./shared-row";
import { sourcePageSchema } from "./source-page";

const text = z.string().trim().min(1);
const sourceFields = { publisher: text.nullable(), title: text, url: webUrlSchema.nullable() };

export const sourceSet = sharedRowHandler({
  fields: sourceFields,
  load: async (db, id) => {
    const row = await db.query.sources.findFirst({
      columns: { ownerId: true, publisher: true, title: true, url: true, visibility: true },
      where: { id },
    });

    return (
      row && {
        problem: row.ownerId || row.visibility !== "public" ? PRIVATE_CONTENT : undefined,
        row: { publisher: row.publisher, title: row.title, url: row.url },
        unit: { id, kind: "source" },
      }
    );
  },
  model: "Source",
  rules:
    "Public sources with no owner. Citation metadata only; identity, fetched text and hashes stay.",
  table: "sources",
  write: (tx, id, values) =>
    tx
      .update(tables.sources)
      .set(z.object(sourceFields).partial().parse(values))
      .where(eq(tables.sources.id, id))
      .returning()
      .then(foundRow),
});

export const sourceNoticeSet = sharedRowHandler({
  fields: { fields: z.array(text), message: text },
  load: async (db, id) => {
    const row = await db.query.sourceChangeNotices.findFirst({
      where: { id },
      with: {
        examBlueprint: { columns: { ownerId: true, visibility: true } },
        source: { columns: { ownerId: true, visibility: true } },
      },
    });

    return (
      row && {
        problem:
          row.source.ownerId ||
          row.source.visibility !== "public" ||
          row.examBlueprint?.ownerId ||
          (row.examBlueprint && row.examBlueprint.visibility !== "public")
            ? PRIVATE_CONTENT
            : undefined,
        row: { fields: row.fields, message: row.message },
        unit: { id: row.sourceId, kind: "source" },
      }
    );
  },
  model: "SourceChangeNotice",
  rules:
    "Public source and public blueprint with no owners. Edits the displayed notice; existing plan-change snapshots keep their copy.",
  table: "source_change_notices",
  write: (tx, id, values) =>
    tx
      .update(tables.sourceChangeNotices)
      .set(
        z
          .object({ fields: z.array(text), message: text })
          .partial()
          .parse(values),
      )
      .where(eq(tables.sourceChangeNotices.id, id))
      .returning()
      .then(foundRow),
});

export const stepCitationSet = sharedRowHandler({
  fields: { sourcePage: sourcePageSchema },
  load: async (db, id) => {
    const row = await db.query.steps.findFirst({
      where: { id },
      with: {
        lesson: { columns: { ownerId: true, visibility: true } },
        source: { columns: { ownerId: true, visibility: true } },
      },
    });

    return (
      row && {
        problem:
          (row.lesson.ownerId ||
          row.lesson.visibility !== "public" ||
          row.source?.ownerId ||
          (row.source && row.source.visibility !== "public")
            ? PRIVATE_CONTENT
            : undefined) ||
          (row.retiredAt || row.staged || !row.sourceId
            ? "A current screen with a source is required."
            : undefined),
        row: { sourcePage: row.sourcePage },
        unit: { id: row.lessonId, kind: "lesson" },
      }
    );
  },
  model: "Step",
  op: "setCitation",
  rules:
    "setCitation: { sourcePage }. Current public lesson screens with public sources only; content and source identity stay.",
  table: "library_steps",
  write: (tx, id, values) =>
    tx
      .update(tables.steps)
      .set({ sourcePage: z.int().nullable().parse(values.sourcePage) })
      .where(eq(tables.steps.id, id))
      .returning()
      .then(foundRow),
});

const lessonCitations = z.array(
  z.object({ articles: z.array(text), searchTerms: z.array(text).default([]), sourceId: idSchema }),
);

const stepCitations = z.array(z.object({ contentHash: text.nullable(), sourceId: idSchema }));

async function publicCitations(db: TransactionClient, ids: string[]) {
  if (new Set(ids).size !== ids.length) {
    return "A source appears once.";
  }

  const found = await db.$count(
    tables.sources,
    matching.sources({ id: { in: [...ids] }, ownerId: { isNull: true }, visibility: "public" }),
  );

  return found === ids.length ? null : "Every cited source must exist and be public with no owner.";
}

export const lessonSourcesSet = sharedRowHandler({
  fields: { citations: lessonCitations },
  load: async (db, id) => {
    const row = await db.query.lessons.findFirst({
      where: { id },
      with: {
        sources: {
          columns: { articles: true, searchTerms: true, sourceId: true },
          orderBy: { sourceId: "asc" },
        },
      },
    });

    return (
      row && {
        problem: row.ownerId || row.visibility !== "public" ? PRIVATE_CONTENT : undefined,
        row: { citations: row.sources },
        unit: { id, kind: "lesson" },
      }
    );
  },
  model: "LessonSource",
  rules:
    "id is the lesson id; set.citations is the full list of { sourceId, articles, searchTerms }: a law's articles, or a guideline's searchTerms that pick its pages when read. Public sources and published public lessons only.",
  table: "library_lessons",
  validate: (_row, next, { db }) =>
    publicCitations(
      db,
      lessonCitations.parse(next.citations).map((row) => row.sourceId),
    ),
  write: async (tx, id, values) => {
    const citations = lessonCitations.parse(values.citations);
    await tx.delete(tables.lessonSources).where(eq(tables.lessonSources.lessonId, id));

    if (citations.length > 0) {
      await tx
        .insert(tables.lessonSources)
        .values(citations.map((row) => ({ ...row, lessonId: id })));
    }
  },
});

export const stepSourcesSet = sharedRowHandler({
  fields: { citations: stepCitations },
  load: async (db, id) => {
    const row = await db.query.steps.findFirst({
      where: { id },
      with: {
        lesson: { columns: { ownerId: true, visibility: true } },
        sources: { columns: { contentHash: true, sourceId: true }, orderBy: { sourceId: "asc" } },
      },
    });

    return (
      row && {
        problem:
          (row.lesson.ownerId || row.lesson.visibility !== "public"
            ? PRIVATE_CONTENT
            : undefined) ||
          (row.retiredAt || row.staged ? "Only current screens can be fixed." : undefined),
        row: { citations: row.sources },
        unit: { id: row.lessonId, kind: "lesson" },
      }
    );
  },
  model: "StepSource",
  rules:
    "id is the step id; set.citations is the full list of { sourceId, contentHash }. Current public lesson screens and public sources only; existing hashes identify the edition cited.",
  table: "library_steps",
  validate: (_row, next, { db }) =>
    publicCitations(
      db,
      stepCitations.parse(next.citations).map((row) => row.sourceId),
    ),
  write: async (tx, id, values) => {
    const citations = stepCitations.parse(values.citations);
    await tx.delete(tables.stepSources).where(eq(tables.stepSources.stepId, id));

    if (citations.length > 0) {
      await tx.insert(tables.stepSources).values(citations.map((row) => ({ ...row, stepId: id })));
    }
  },
});
