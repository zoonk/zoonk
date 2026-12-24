import "server-only";
import { prisma } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type StoredChange, contentFixChangesSchema } from "../../content-fixes/contract";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges } from "../changes/publish-brand-changes";

const MAX_REQUEST_KEY = 60;

const text = z.string();
const lessonSchema = z.strictObject({ description: text, title: text });

const partSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    audience: z.enum(["public", "team"]),
    description: text,
    kind: z.literal("course"),
    language: z.enum(SUPPORTED_LOCALES),
    lesson: text,
    title: text,
  }),
  z.strictObject({
    courseId: uuidSchema(),
    kind: z.literal("chapter"),
    lesson: lessonSchema,
    title: text,
  }),
  lessonSchema.extend({ chapterId: uuidSchema(), kind: z.literal("lesson") }),
]);

const inputSchema = z.strictObject({
  part: partSchema,
  /** The same press sent twice adds it once. */
  requestKey: z.string().min(1).max(MAX_REQUEST_KEY),
});

export type NewCoursePart = z.infer<typeof partSchema>;

/** A chapter and a course start with one lesson, and are about what it's about until they grow. */
function toChange(part: NewCoursePart): object {
  if (part.kind === "lesson") {
    const { kind: _kind, ...create } = part;
    return { create, model: "Lesson" };
  }

  if (part.kind === "chapter") {
    const { courseId, lesson, title } = part;

    return {
      create: { courseId, description: lesson.description, lessons: [lesson], title },
      model: "Chapter",
    };
  }

  const { audience, description, language, lesson, title } = part;
  const lessons = [{ description, title: lesson }];

  return {
    create: { audience, chapters: [{ description, lessons, title }], description, language, title },
    model: "Course",
  };
}

type Added = { courseId?: string; lessonId?: string };

function readAdded(change: StoredChange | undefined): Added {
  if (change?.op !== "create") {
    return {};
  }

  if (change.model === "Course") {
    return { courseId: change.id, lessonId: change.row.chapters[0]?.lessons[0]?.id };
  }

  return change.model === "Chapter"
    ? { lessonId: change.row.lessons[0]?.id }
    : { lessonId: change.id };
}

/**
 * Adds a lesson, a chapter or a course someone on the team named, with a first lesson nobody wrote
 * yet: they write it by hand, or our AI does once the first person reaches it. Answers which lesson
 * to open.
 */
export async function addCoursePart({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<PublishAnswer & Added> {
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { part, requestKey } = parsed.data;

  const answer = toPublishAnswer(
    await publishBrandChanges({
      input: { fixes: [{ changes: [toChange(part)] }], requestKey },
      organizationId,
    }),
  );

  // One that goes live a moment later, behind a colleague's, is named already.
  if (!("batchId" in answer)) {
    return answer;
  }

  const fix = await prisma.orm.public.ContentFix.where({ batchId: answer.batchId }).first();
  const [change] = fix ? contentFixChangesSchema.parse(fix.changes) : [];

  return { ...answer, ...readAdded(change) };
}
