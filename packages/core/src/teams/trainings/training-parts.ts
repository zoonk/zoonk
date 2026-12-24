import { type TransactionClient, prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { readWrittenAt } from "../languages/find-stale-lessons";
import { findCourseTest } from "./course-test";
import { readPolicyDocument } from "./policy-document";

export const writingSchema = z.enum(["failed", "notStarted", "written", "writing"]);

export const testSchema = z
  .object({
    id: uuidSchema(),
    /** A lesson was written after its questions. */
    isOld: z.boolean(),
    isPlaced: z.boolean(),
    isRead: z.boolean(),
    /** What it takes to pass, in percent. Null before anybody is asked them. */
    mark: z.int().nullable(),
    title: z.string(),
    writing: writingSchema,
  })
  .nullable();

export const situationSchema = z
  .object({
    id: uuidSchema(),
    isRead: z.boolean(),
    /** Whether it passed its own test since it last changed. */
    isTested: z.boolean(),
    title: z.string(),
  })
  .nullable();

export const policySchema = z
  .object({
    documentId: uuidSchema().nullable(),
    /** The document says something else by now. */
    isOld: z.boolean(),
    language: z.string(),
    title: z.string(),
    words: z.string(),
  })
  .nullable();

export function toWriting({
  isWritten,
  state,
}: {
  isWritten: boolean;
  state: string | undefined;
}): z.output<typeof writingSchema> {
  if (isWritten) {
    return "written";
  }

  if (state === "generating") {
    return "writing";
  }

  return state === "failed" ? "failed" : "notStarted";
}

/** Its newest test, whether people get it yet or it waits for a yes. */
export async function readTest(
  db: TransactionClient,
  {
    edition: { courseId, organizationId, readLessonIds },
    lessonIds,
    mark,
  }: {
    edition: { courseId: string; organizationId: string; readLessonIds: string[] };
    lessonIds: readonly string[];
    mark: number | null;
  },
) {
  const test = await findCourseTest(db, { courseId, organizationId });

  if (!test) {
    return null;
  }

  const { id, isPlaced, isWritten, title } = test;

  const [states, writtenAt] = await Promise.all([
    getLessonGenerationStates([id], db),
    readWrittenAt(db, [id, ...lessonIds]),
  ]);

  const askedAt = writtenAt.get(id);

  return {
    id,
    isOld:
      askedAt !== undefined &&
      lessonIds.some((lessonId) => (writtenAt.get(lessonId) ?? askedAt) > askedAt),
    isPlaced,
    isRead: readLessonIds.includes(id),
    mark: isPlaced ? mark : null,
    title,
    writing: toWriting({ isWritten, state: states.get(id)?.status }),
  };
}

/** The words people sign, and whether their document still says the same. */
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
