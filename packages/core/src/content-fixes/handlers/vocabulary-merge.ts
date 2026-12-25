import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { toSerbianLatin } from "@zoonk/utils/reading-script";
import { z } from "zod";
import { isInStoredScript } from "../../library/language/_utils/romanization";
import { refuse } from "../_utils/resolved-change";
import { findLessonsWithWordTiles } from "../_utils/word-tile-lessons";
import { defineFixHandler, idSchema } from "./fix-handler";
import { mergeSentenceReferences, mergeWordReferences } from "./vocabulary-merge-references";
import { TABLE, UNIT_KIND, type VocabularyModel, loadRow } from "./vocabulary-row";

const LATIN = /\p{Script=Latin}/u;
const CYRILLIC = /\p{Script=Cyrillic}/u;

function isCyrillicTwin({ model, text }: { model: VocabularyModel; text: string }) {
  return (
    CYRILLIC.test(text) &&
    (model === "Word" ? !LATIN.test(text) : isInStoredScript({ language: "sr", text }))
  );
}

const RULES = {
  Sentence:
    "Merge a Latin Serbian sentence into its Cyrillic twin in the same organization. The Cyrillic sentence must transliterate to the Latin text, ignoring case. Move lesson, screen and pronunciation-review links, keep the Cyrillic lesson link where both exist, update spoken screens and regenerate sentence orders. Delete the Latin sentence. A merge cannot be reverted.",
  Word: "Merge a Latin Serbian word into its Cyrillic twin in the same organization. The Cyrillic word must transliterate to the Latin text, ignoring case. Fix any tiles still using the Latin spelling first. Move lesson, screen, pronunciation-guide and learner links. Keep existing Cyrillic lesson links and pronunciation guides on conflicts. Keep the latest review of each meaning, the earliest learned date and the highest pronunciation stage, breaking ties by the latest review then update, with a sentence from either review if needed. Delete the Latin word. A merge cannot be reverted.",
};

async function loadReferences(db: TransactionClient, model: VocabularyModel, id: string) {
  const where = model === "Word" ? { wordId: id } : { sentenceId: id };
  const select = { columns: { lessonId: true } } as const;

  const [steps, links, reviews, learners, guides, meanings] = await Promise.all([
    db.query.steps.findMany({
      columns: { ...select.columns, id: true, kind: true },
      orderBy: { id: "asc" },
      where,
    }),
    model === "Word"
      ? db.query.lessonWords.findMany({ ...select, where: { wordId: id } })
      : db.query.lessonSentences.findMany({ ...select, where: { sentenceId: id } }),
    db.$count(tables.pronunciationReviews, matching.pronunciationReviews(where)),
    model === "Word" ? db.$count(tables.learnerWords, eq(tables.learnerWords.wordId, id)) : 0,
    model === "Word"
      ? db.$count(tables.wordPronunciations, eq(tables.wordPronunciations.wordId, id))
      : 0,
    model === "Word"
      ? db.$count(tables.wordMeaningReviews, eq(tables.wordMeaningReviews.wordId, id))
      : 0,
  ]);

  return {
    guides,
    learners,
    lessonIds: [...new Set([...steps, ...links].map((row) => row.lessonId))].toSorted(),
    links: links.length,
    reviews: reviews + meanings,
    spokenStepIds: steps.filter((step) => step.kind === "spokenAnswer").map((step) => step.id),
    stepIds: steps.map((step) => step.id),
  };
}

function defineMerge<Model extends VocabularyModel>(model: Model) {
  const schema = z.strictObject({ id: idSchema, mergeInto: idSchema, model: z.literal(model) });

  const storedSchema = schema.extend({
    lessonIds: z.array(idSchema),
    op: z.literal("mergeInto"),
    sourceText: z.string(),
    spokenStepIds: z.array(idSchema),
    stepIds: z.array(idSchema),
    targetText: z.string(),
  });

  return defineFixHandler({
    apply: async (tx, change) => {
      if (model === "Word") {
        await mergeWordReferences(tx, { ...change, text: change.targetText });

        foundRow(
          await tx
            .delete(tables.words)
            .where(eq(tables.words.id, change.id))
            .returning({ id: tables.words.id }),
        );
      } else {
        await mergeSentenceReferences(tx, change);

        foundRow(
          await tx
            .delete(tables.sentences)
            .where(eq(tables.sentences.id, change.id))
            .returning({ id: tables.sentences.id }),
        );
      }
    },
    lockIds: ({ id, mergeInto }) => [id, mergeInto],
    model,
    op: "mergeInto",
    proposal: {
      example: {
        id: "00000000-0000-4000-8000-000000000001",
        mergeInto: "00000000-0000-4000-8000-000000000002",
        model,
      },
      rules: RULES[model],
      schema,
    },
    resolve: async (db, proposed) => {
      const { id, mergeInto } = proposed;

      const [source, target] = await Promise.all([
        loadRow(db, { id, model }),
        loadRow(db, { id: mergeInto, model }),
      ]);

      if (
        !source ||
        !target ||
        source.readingKey !== target.readingKey ||
        source.targetLanguage !== "sr" ||
        target.targetLanguage !== "sr" ||
        source.organizationId !== target.organizationId ||
        !LATIN.test(source.text) ||
        CYRILLIC.test(source.text) ||
        !isCyrillicTwin({ model, text: target.text }) ||
        toSerbianLatin(target.text).normalize().toLowerCase() !==
          source.text.normalize().toLowerCase()
      ) {
        return refuse("Merge a Latin Serbian row into its Cyrillic twin in the same organization.");
      }

      if (model === "Word") {
        const tiles = await findLessonsWithWordTiles(db, {
          targetLanguage: "sr",
          word: source.text,
        });

        if (tiles.length > 0) {
          return refuse(
            "Fix the lessons' reading, fill-in-the-blank and distractor tiles still using the Latin word before merging it.",
          );
        }
      }

      const { guides, learners, lessonIds, links, reviews, spokenStepIds, stepIds } =
        await loadReferences(db, model, id);

      return {
        effects: [
          {
            guides,
            kind: "vocabularyMerged" as const,
            learners,
            links,
            reviews,
            sourceText: source.text,
            steps: stepIds.length,
            targetText: target.text,
          },
        ],
        ok: true,
        stored: {
          ...proposed,
          lessonIds,
          op: "mergeInto" as const,
          sourceText: source.text,
          spokenStepIds,
          stepIds,
          targetText: target.text,
        },
        unit: { id: mergeInto, kind: UNIT_KIND[model] },
      };
    },
    revert: async () =>
      refuse("A merged row shares progress with its twin and cannot be restored."),
    stored: storedSchema,
    table: TABLE[model],
    targets: ({ id, mergeInto, stepIds }) => [
      { id, model, part: "mergeInto" },
      { id: mergeInto, model, part: "mergeInto" },
      ...stepIds.map((stepId) => ({ id: stepId, model: "Step", part: "content" })),
    ],
    toProposed: ({ id, mergeInto }) => ({ id, mergeInto, model }),
  });
}

export const wordMerge = defineMerge("Word");
export const sentenceMerge = defineMerge("Sentence");
