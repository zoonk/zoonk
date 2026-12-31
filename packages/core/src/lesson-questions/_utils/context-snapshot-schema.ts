import "server-only";
import { type LessonQuestionContextSnapshot } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { GOAL_TUTOR_PAGES } from "@zoonk/ai/tasks/tutor/goal-tutor-pages";
import { z } from "zod";
import { examQuestionsSourceSchema } from "../../library/exams/blueprint-past-contract";
import {
  chapterSnapshotSchema,
  screenSnapshotSchema,
  standaloneScreenSnapshotSchema,
} from "./screen-snapshot-schema";

const courseLevelSchema = z.object({
  chapters: z.array(z.string()),
  inPlan: z.boolean(),
  level: z.string(),
});

const courseOutlineSchema = z.object({
  description: z.string().nullable(),
  levels: z.array(courseLevelSchema),
  targetLanguage: z.string().nullable(),
  title: z.string(),
});

const tutorLinkSchema = z
  .discriminatedUnion("kind", [
    z.object({ blockId: z.string(), kind: z.literal("block") }),
    z.object({ kind: z.literal("challenge"), planItemId: z.string() }),
    z.object({ kind: z.literal("page"), page: z.enum(GOAL_TUTOR_PAGES) }),
    z.object({ key: z.string(), kind: z.literal("subject") }),
  ])
  .nullable();

const snapshotMocksSchema = z.object({
  cadence: z.string(),
  turns: z.array(z.object({ day: z.number().nullable(), from: z.string() })),
});

const planScopeSnapshotSchema = z.object({
  challenges: z.array(z.object({ link: tutorLinkSchema })),
  chapters: z
    .object({
      ahead: z.array(z.string()),
      easier: z.array(z.string()),
      leftOut: z.array(z.string()),
    })
    .optional(),
  course: courseOutlineSchema.nullable(),
  exam: z
    .object({
      days: z.array(z.object({ date: z.string(), label: z.string().nullable() })),
      formats: z.array(z.string()),
      fromMaterial: z.boolean(),
      name: z.string(),
      official: z.boolean(),
      otherDates: z.array(z.object({ date: z.string(), label: z.string() })),
      questionCount: z.number().nullable(),
      questionsSource: examQuestionsSourceSchema,
      rules: z.array(z.string()),
      scoring: z.string().nullable(),
      source: z.string().nullable(),
      subjects: z.array(
        z.object({
          fromLatestEdition: z.literal(true).optional(),
          group: z.string().nullable(),
          name: z.string(),
          questions: z.number().nullable(),
        }),
      ),
    })
    .nullable(),
  goal: z.object({
    contentCountry: z.string().optional(),
    cutoff: z
      .object({
        edition: z.string().nullable(),
        maxScore: z.number(),
        quota: z.string().nullable(),
        score: z.number(),
        source: z.string(),
        target: z.string(),
      })
      .nullable(),
    kind: z.string(),
    target: z.string().nullable(),
    targetDate: z.string().nullable(),
    title: z.string(),
    variety: z.object({ chosen: z.string(), lessons: z.string() }).optional(),
  }),
  language: z.string(),
  learnerHomeCountry: z.string().optional(),
  lessonConnection: z.string().optional(),
  mistakes: z.array(
    z.object({
      answer: z.string().nullable(),
      correctAnswer: z.string().nullable(),
      fixed: z.literal(true).optional(),
      question: z.string(),
      skill: z.string().nullable(),
    }),
  ),
  mocksInPlan: z.boolean().optional(),
  // Missing privacy marks must default to private.
  privateContent: z.boolean().default(true),
  scope: z.object({ kind: z.literal("plan") }),
  screen: screenSnapshotSchema.optional(),
  selectedGoal: z.literal(true).optional(),
  setup: z
    .object({
      areas: z.array(
        z.object({
          focusPart: z.string().nullable(),
          focused: z.boolean(),
          name: z.string(),
          pastBasics: z.boolean(),
          reduced: z.boolean(),
          skipped: z.boolean(),
        }),
      ),
      difficultyBias: z.string(),
      // Snapshots saved before the learner could choose these have none of them.
      mocks: snapshotMocksSchema.optional(),
      ownLevel: z.string().nullable(),
      practice: z.object({ amount: z.string(), until: z.string().nullable() }).optional(),
      review: z.object({ off: z.boolean(), until: z.string().nullable() }).optional(),
      writtenCadence: z.string().nullable(),
      writtenLessonsBetween: z.record(z.string(), z.number()).optional(),
      writtenTests: z.array(z.object({ name: z.string(), skipped: z.boolean() })).optional(),
    })
    .nullable(),
  stage: z
    .object({
      chapters: z.array(chapterSnapshotSchema),
      chaptersDone: z.number().int(),
      chaptersLater: z.number().int(),
      lessonsDone: z.int().nonnegative().optional(),
      lessonsTotal: z.int().nonnegative().optional(),
      number: z.number().int(),
    })
    .nullable()
    .default(null),
  today: z
    .object({
      date: z.string(),
      following: z.object({ lessons: z.int().positive(), title: z.string() }).nullish(),
      items: z.array(
        z.object({
          canDo: z.string().nullable(),
          goalConnection: z.string().optional(),
          kind: z.string(),
          link: tutorLinkSchema.optional(),
          minutes: z.number().nullable(),
          status: z.string(),
          title: z.string().nullable(),
        }),
      ),
    })
    .nullable(),
  version: z.literal(1),
});

const lessonQuestionContextSnapshotSchema = z.union([
  standaloneScreenSnapshotSchema,
  planScopeSnapshotSchema,
]);

const databaseContextSnapshotSchema = z.record(z.string(), z.json());

export function parseLessonQuestionContextSnapshot(value: unknown): LessonQuestionContextSnapshot {
  return lessonQuestionContextSnapshotSchema.parse(value);
}

export function toDatabaseLessonQuestionContextSnapshot(snapshot: LessonQuestionContextSnapshot) {
  return databaseContextSnapshotSchema.parse(snapshot);
}
