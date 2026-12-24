import { type TransactionClient, and, countRows, found, listOf, related, sql } from "@zoonk/db";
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
    const row = await db.orm.public.Source.where({ id })
      .select("ownerId", "publisher", "title", "url", "visibility")
      .first();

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
  table: sql`sources`,
  write: (tx, id, values) =>
    found(
      tx.orm.public.Source.where({ id }).updateAll(z.object(sourceFields).partial().parse(values)),
    ),
});

export const sourceNoticeSet = sharedRowHandler({
  fields: { fields: z.array(text), message: text },
  load: async (db, id) => {
    const row = await db.orm.public.SourceChangeNotice.where({ id })
      .include("examBlueprint", (examBlueprint) => examBlueprint.select("ownerId", "visibility"))
      .include("source", (sourceRows) => sourceRows.select("ownerId", "visibility"))
      .first();

    return (
      row && {
        problem:
          related(row.source).ownerId ||
          related(row.source).visibility !== "public" ||
          row.examBlueprint?.ownerId ||
          (row.examBlueprint && row.examBlueprint.visibility !== "public")
            ? PRIVATE_CONTENT
            : undefined,
        row: { fields: listOf(row.fields), message: row.message },
        unit: { id: row.sourceId, kind: "source" },
      }
    );
  },
  model: "SourceChangeNotice",
  rules:
    "Public source and public blueprint with no owners. Edits the displayed notice; existing plan-change snapshots keep their copy.",
  table: sql`source_change_notices`,
  write: (tx, id, values) =>
    found(
      tx.orm.public.SourceChangeNotice.where({ id }).updateAll(
        z
          .object({ fields: z.array(text), message: text })
          .partial()
          .parse(values),
      ),
    ),
});

export const stepCitationSet = sharedRowHandler({
  fields: { sourcePage: sourcePageSchema },
  load: async (db, id) => {
    const row = await db.orm.public.Step.where({ id })
      .include("lesson", (lesson) => lesson.select("ownerId", "visibility"))
      .include("source", (sourceRows) => sourceRows.select("ownerId", "visibility"))
      .first();

    return (
      row && {
        problem:
          (related(row.lesson).ownerId ||
          related(row.lesson).visibility !== "public" ||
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
  table: sql`library_steps`,
  write: (tx, id, values) =>
    found(
      tx.orm.public.Step.where({ id }).updateAll({
        sourcePage: z.int().nullable().parse(values.sourcePage),
      }),
    ),
});

const lessonCitations = z.array(
  z.object({ articles: z.array(text), searchTerms: z.array(text).default([]), sourceId: idSchema }),
);

const stepCitations = z.array(z.object({ contentHash: text.nullable(), sourceId: idSchema }));

async function publicCitations(db: TransactionClient, ids: string[]) {
  if (new Set(ids).size !== ids.length) {
    return "A source appears once.";
  }

  const known = await countRows(
    db.orm.public.Source.where((row) =>
      and(row.id.in(ids), row.ownerId.isNull(), row.visibility.eq("public")),
    ),
  );

  return known === ids.length ? null : "Every cited source must exist and be public with no owner.";
}

export const lessonSourcesSet = sharedRowHandler({
  fields: { citations: lessonCitations },
  load: async (db, id) => {
    const row = await db.orm.public.Lesson.where({ id })
      .include("sources", (sources) =>
        sources
          .orderBy((source) => source.sourceId.asc())
          .select("articles", "searchTerms", "sourceId"),
      )
      .first();

    return (
      row && {
        problem: row.ownerId || row.visibility !== "public" ? PRIVATE_CONTENT : undefined,
        row: {
          citations: row.sources.map((source) => ({
            articles: listOf(source.articles),
            searchTerms: listOf(source.searchTerms),
            sourceId: source.sourceId,
          })),
        },
        unit: { id, kind: "lesson" },
      }
    );
  },
  model: "LessonSource",
  rules:
    "id is the lesson id; set.citations is the full list of { sourceId, articles, searchTerms }: a law's articles, or a guideline's searchTerms that pick its pages when read. Public sources and published public lessons only.",
  table: sql`library_lessons`,
  validate: (_row, next, { db }) =>
    publicCitations(
      db,
      lessonCitations.parse(next.citations).map((row) => row.sourceId),
    ),
  write: async (tx, id, values) => {
    const citations = lessonCitations.parse(values.citations);
    await tx.orm.public.LessonSource.where({ lessonId: id }).deleteAndCount();

    await tx.orm.public.LessonSource.createAndCount(
      citations.map((row) => ({ ...row, lessonId: id })),
    );
  },
});

export const stepSourcesSet = sharedRowHandler({
  fields: { citations: stepCitations },
  load: async (db, id) => {
    const row = await db.orm.public.Step.where({ id })
      .include("lesson", (lesson) => lesson.select("ownerId", "visibility"))
      .include("sources", (sources) =>
        sources.orderBy((source) => source.sourceId.asc()).select("contentHash", "sourceId"),
      )
      .first();

    return (
      row && {
        problem:
          (related(row.lesson).ownerId || related(row.lesson).visibility !== "public"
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
  table: sql`library_steps`,
  validate: (_row, next, { db }) =>
    publicCitations(
      db,
      stepCitations.parse(next.citations).map((row) => row.sourceId),
    ),
  write: async (tx, id, values) => {
    const citations = stepCitations.parse(values.citations);
    await tx.orm.public.StepSource.where({ stepId: id }).deleteAndCount();
    await tx.orm.public.StepSource.createAndCount(citations.map((row) => ({ ...row, stepId: id })));
  },
});
