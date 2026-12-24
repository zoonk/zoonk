import { type GenerationStatus, type TransactionClient, prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { readChangedAt } from "../languages/find-stale-lessons";
import { type Brief, TEST_WORK, isGoing } from "./brief";
import { findCourseTest } from "./course-test";
import { readPolicyDocument } from "./policy-document";

export const namingSchema = z.enum(["done", "failed", "going"]);
export const writingSchema = z.enum(["failed", "notStarted", "written", "writing"]);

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
  .object({ id: uuidSchema(), isRead: z.boolean(), isTested: z.boolean(), title: z.string() })
  .nullable();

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
  isGoing: isWriting,
  isWritten,
  state,
}: {
  isGoing: boolean | null;
  isWritten: boolean;
  state: string | undefined;
}): z.output<typeof writingSchema> {
  if (isWritten) {
    return "written";
  }

  if (isWriting === false) {
    return "failed";
  }

  if (state === "generating") {
    return "writing";
  }

  return isWriting === null && state === "failed" ? "failed" : "notStarted";
}

type OfEdition = { courseId: string; organizationId: string; readLessonIds: string[] };

/** One language's reads as the course's own, and it's there once it is in every language. */
export async function readTest(
  db: TransactionClient,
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
      findCourseTest(db, { courseId, organizationId }),
    ),
  );

  if (!test) {
    return null;
  }

  const { id, isPlaced, title } = test;
  const missing = [test, ...translated].find((one) => one && !one.isWritten);

  const [states, changedAt] = await Promise.all([
    getLessonGenerationStates(missing ? [missing.id] : [], db),
    readChangedAt(db, { editedAt: brief.editedAt, lessonIds: [id, ...lessonIds] }),
  ]);

  const askedAt = changedAt.get(id);

  return {
    id,
    isOld:
      askedAt !== undefined &&
      lessonIds.some((lessonId) => (changedAt.get(lessonId) ?? askedAt) > askedAt),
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
    ? await readPolicyDocument(prisma, { documentId: policyDocumentId, organizationId })
    : null;

  return {
    documentId: policyDocumentId,
    isOld: Boolean(document?.words) && document?.words !== policy.words,
    language: policy.language,
    title: policy.title ?? "",
    words: policy.words,
  };
}
