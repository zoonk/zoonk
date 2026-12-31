import { practicePageSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { type GenerationStatus, type TeamsSituation, type TransactionClient, db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { type LessonIcon, lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { readAsOf, readChangedAt } from "../languages/lesson-dates";
import { type Brief, TEST_WORK, isGoing, isNamedOnly } from "./brief";
import { findCourseTest } from "./course-test";
import { readPolicyDocument } from "./policy-document";

export const namingSchema = z.enum(["done", "failed", "going"]);

/**
 * Where a course stands. `named`: its lessons have names, and nobody said to write them yet. `notNamed`: we couldn't
 * name them. `written` is said of anything nobody works on, whatever became of each lesson.
 */
export const stageSchema = z.enum(["named", "naming", "notNamed", "writing", "written"]);

export function toStage(
  brief: Brief,
  { isGoing: isWorkedOn, naming }: { isGoing: boolean; naming: z.output<typeof namingSchema> },
): z.output<typeof stageSchema> {
  if (naming !== "done") {
    return naming === "going" ? "naming" : "notNamed";
  }

  if (isNamedOnly(brief)) {
    return "named";
  }

  return isWorkedOn ? "writing" : "written";
}

/**
 * `asTheyGo`: one of Zoonk's, written when somebody gets there. Whether it is by now isn't said, since that would tell
 * a small company how far its people are. `empty`: somebody added it to write themselves, and hasn't yet.
 */
export const writingSchema = z.enum([
  "asTheyGo",
  "empty",
  "failed",
  "notStarted",
  "written",
  "writing",
]);

export const testSchema = z
  .object({
    id: uuidSchema(),
    isOld: z.boolean(),
    isPlaced: z.boolean(),
    isRead: z.boolean(),
    mark: z.int().nullable(),
    title: z.string(),
    writing: writingSchema,
  })
  .nullable();

export const situationSchema = z
  .object({
    id: uuidSchema(),
    isRead: z.boolean(),
    isTested: z.boolean(),
    /** Who it's with, as its page says them, to draw their face. */
    person: practicePageSchema.shape.person
      .pick({ age: true, gender: true, name: true })
      .nullable(),
    picture: lessonIconSchema.nullable(),
    title: z.string(),
  })
  .nullable();

export function toSituation(
  { id, page, state, title }: Pick<TeamsSituation, "id" | "page" | "state" | "title">,
  { picture, readIds }: { picture: LessonIcon | null; readIds: readonly string[] },
): z.input<typeof situationSchema> {
  return {
    id,
    isRead: readIds.includes(id),
    isTested: state === "ready",
    person: practicePageSchema.safeParse(page).data?.person ?? null,
    picture,
    title,
  };
}

export const policySchema = z
  .object({
    documentId: uuidSchema().nullable(),
    isOld: z.boolean(),
    language: z.string(),
    title: z.string(),
    words: z.string(),
  })
  .nullable();

/**
 * What isn't there and nobody works on couldn't be written, whatever its last run left it at. `isGoing` is null
 * for a course of ours: it's written once for everybody, so only its own state says how it goes.
 */
export function toNaming({
  isGoing: isNaming,
  status,
}: {
  isGoing: boolean | null;
  status: GenerationStatus | null | undefined;
}): z.output<typeof namingSchema> {
  if (!status || status === "completed") {
    return "done";
  }

  return (isNaming ?? status !== "failed") ? "going" : "failed";
}

/** The same, for one of its lessons. */
export function toWriting({
  isByHand = false,
  isGoing: isWriting,
  isWritten,
  state,
}: {
  isByHand?: boolean;
  isGoing: boolean | null;
  isWritten: boolean;
  state: string | undefined;
}): z.output<typeof writingSchema> {
  if (isWritten) {
    return "written";
  }

  if (isWriting === false) {
    return isByHand ? "empty" : "failed";
  }

  if (state === "generating") {
    return "writing";
  }

  return isWriting === null && state === "failed" ? "failed" : "notStarted";
}

type OfEdition = { courseId: string; organizationId: string; readLessonIds: string[] };

/**
 * One language's reads as the course's own. A new one is there once it is in every language. When people have it, a
 * language that's still on its way says so in its own row.
 */
export async function readTest(
  client: TransactionClient,
  {
    brief,
    editions: [first, ...others],
    lessonIds,
    mark,
  }: {
    brief: Brief;
    editions: readonly [OfEdition, ...OfEdition[]];
    lessonIds: readonly string[];
    mark: number | null;
  },
) {
  const [test, ...translated] = await Promise.all(
    [first, ...others].map(({ courseId, organizationId }) =>
      findCourseTest(client, { courseId, organizationId }),
    ),
  );

  if (!test) {
    return null;
  }

  const { id, isPlaced, title } = test;
  const needed = isPlaced ? [test] : [test, ...translated];
  const missing = needed.find((one) => one && !one.isWritten);
  const { asOf } = brief;

  const [states, changedAt, saidAt] = await Promise.all([
    getLessonGenerationStates(missing ? [missing.id] : [], client),
    readChangedAt(client, { asOf, lessonIds }),
    readAsOf(client, { asOf, lessonIds: [id] }),
  ]);

  const askedAt = saidAt.get(id);

  return {
    id,
    isOld:
      askedAt !== undefined &&
      lessonIds.some(
        (lessonId) => lessonId !== id && (changedAt.get(lessonId) ?? askedAt) > askedAt,
      ),
    isPlaced,
    isRead: first.readLessonIds.includes(id),
    mark: isPlaced ? mark : null,
    title,
    writing: toWriting({
      isGoing: isGoing(brief, TEST_WORK),
      isWritten: !missing,
      state: states.get(missing?.id ?? "")?.status,
    }),
  };
}

export async function readPolicy({
  organizationId,
  policy,
  policyDocumentId,
}: {
  organizationId: string;
  policy: { hash: string; language: string; title: string | null; words: string } | null;
  policyDocumentId: string | null;
}) {
  if (!policy) {
    return null;
  }

  const document = policyDocumentId
    ? await readPolicyDocument(db, { documentId: policyDocumentId, organizationId })
    : null;

  return {
    documentId: policyDocumentId,
    isOld: Boolean(document?.words) && document?.words !== policy.words,
    language: policy.language,
    title: policy.title ?? "",
    words: policy.words,
  };
}
