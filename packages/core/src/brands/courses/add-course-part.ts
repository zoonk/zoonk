import "server-only";
import { db, tables } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type StoredChange, contentFixChangesSchema } from "../../content-fixes/contract";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges } from "../changes/publish-brand-changes";

const MAX_REQUEST_KEY = 60;

const text = z.string();
const lessonSchema = z.strictObject({ description: text, title: text });

/** What a page's course is made of has names alone: nobody reads what a part of it covers. */
const partSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    description: text,
    kind: z.literal("teamCourse"),
    language: z.enum(SUPPORTED_LOCALES),
    lesson: text,
    title: text,
  }),
  z.strictObject({
    courseId: uuidSchema(),
    kind: z.literal("teamChapter"),
    lesson: lessonSchema,
    title: text,
  }),
  lessonSchema.extend({ chapterId: uuidSchema(), kind: z.literal("teamLesson") }),
  z.strictObject({
    kind: z.literal("course"),
    language: z.enum(SUPPORTED_LOCALES),
    productId: uuidSchema(),
    title: text,
  }),
  z.strictObject({
    courseId: uuidSchema(),
    /** What the only chapter is called from now on, since people read its name once there are two. */
    first: z.strictObject({ id: uuidSchema(), title: text, was: text }).optional(),
    kind: z.literal("chapter"),
    originalId: uuidSchema().optional(),
    title: text,
  }),
  z.strictObject({
    chapterId: uuidSchema(),
    kind: z.literal("lesson"),
    originalId: uuidSchema().optional(),
    /** A page of the company's documents our AI can write it from. */
    pageId: uuidSchema().optional(),
    title: text,
  }),
]);

const inputSchema = z.strictObject({
  part: partSchema,
  /** The same press sent twice adds it once. */
  requestKey: z.string().min(1).max(MAX_REQUEST_KEY),
});

export type NewCoursePart = z.infer<typeof partSchema>;

/**
 * A team's chapter or course starts with one lesson, and is about what it's about until it grows. A
 * page's starts empty, since nobody finds it until it's published.
 */
function toChange(part: NewCoursePart): object {
  switch (part.kind) {
    case "teamCourse": {
      const { description, language, lesson, title } = part;
      const lessons = [{ description, title: lesson }];

      return {
        create: {
          audience: "team",
          chapters: [{ description, lessons, title }],
          description,
          language,
          title,
        },
        model: "Course",
      };
    }
    case "teamChapter": {
      const { courseId, lesson, title } = part;

      return {
        create: { courseId, description: lesson.description, lessons: [lesson], title },
        model: "Chapter",
      };
    }
    case "course": {
      const { kind: _kind, ...course } = part;
      const chapters = [{ lessons: [], title: course.title }];
      return { create: { ...course, chapters, kind: "howTo" }, model: "Course" };
    }
    case "chapter": {
      const { first: _first, kind: _kind, ...create } = part;
      return { create, model: "Chapter" };
    }
    case "lesson": {
      const { kind: _kind, pageId: _pageId, ...create } = part;
      return { create, model: "Lesson" };
    }
    case "teamLesson": {
      const { kind: _kind, ...create } = part;
      return { create, model: "Lesson" };
    }
    default:
      return part satisfies never;
  }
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

/** What our AI writes a lesson from. A page that isn't the company's own, for customers, ties nothing. */
async function tieToPage({
  lessonId,
  organizationId,
  pageId,
}: {
  lessonId: string;
  organizationId: string;
  pageId: string;
}): Promise<void> {
  const page = await db.query.brandDocumentSources.findFirst({
    columns: { sourceId: true },
    where: {
      document: { archivedAt: { isNull: true }, audience: "public", organizationId },
      sourceId: pageId,
    },
  });

  if (page) {
    await db
      .insert(tables.lessonSources)
      .values({ lessonId, sourceId: page.sourceId })
      .onConflictDoNothing();
  }
}

/**
 * Adds a lesson, a chapter or a course someone on the team named. Nobody wrote its lessons yet: a
 * team's are written by hand, or by our AI once the first person reaches them, and a page's wait for
 * the team. Answers which lesson to open.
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
      input: {
        fixes: [
          { changes: [toChange(part)] },
          ...(part.kind === "chapter" && part.first
            ? [
                {
                  changes: [
                    { id: part.first.id, model: "Chapter", set: { title: part.first.title } },
                  ],
                },
              ]
            : []),
        ],
        requestKey,
      },
      organizationId,
      seen:
        part.kind === "chapter" && part.first
          ? [{ field: "title", id: part.first.id, value: part.first.was }]
          : undefined,
    }),
  );

  // One that goes live a moment later, behind a colleague's, is named already.
  if (!("batchId" in answer)) {
    return answer;
  }

  const fix = await db.query.contentFixes.findFirst({
    orderBy: { id: "asc" },
    where: { batchId: answer.batchId },
  });

  const [change] = fix ? contentFixChangesSchema.parse(fix.changes) : [];
  const added = readAdded(change);

  if (part.kind === "lesson" && part.pageId && added.lessonId && fix?.organizationId) {
    const { lessonId } = added;
    await tieToPage({ lessonId, organizationId: fix.organizationId, pageId: part.pageId });
  }

  return { ...answer, ...added };
}
