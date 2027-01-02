import {
  type AcademyCourseKind,
  type CourseLevel,
  type LibraryVisibility,
  type TransactionClient,
} from "@zoonk/db";
import { z } from "zod";
import { type FixScope } from "../_utils/fix-scope";
import { type ContentFixMediaNeed } from "../media-schema";
import { idSchema } from "./fix-handler";
import { resolveScreenList, toStoredScreens } from "./lesson-screens/resolve-screens";
import {
  type StoredScreens,
  rowsNamedIn,
  storedScreensSchema,
  writtenScreensFields,
} from "./lesson-screens/schema";
import { toNewScreenLesson } from "./lesson-screens/snapshot";
import { newRowIds } from "./new-row-ids";

const MAX_TITLE = 120;
const MAX_TEXT = 600;
const MAX_LESSONS = 10;

/** Where a company's own lessons start, since it says nothing of levels. */
export const FIRST_LEVEL: CourseLevel = "beginner";

export const lessonRules =
  "Each lesson is { title, description, canDo?, ideas?, screens? }. With screens it's ready once approved, and writing it costs nothing. Without them, Zoonk's AI writes it when the first person reaches it, on the company's bill.";

/** A company that trains its people reads every lesson before anybody gets the course. */
export const teamsLessonRules =
  "Each lesson is { title, description, canDo?, ideas?, screens? }. Send its screens, and writing it costs nothing: describe_changes with guide: lesson says how. Without them, nobody can say yes to the course until a person there has Zoonk write them, on the company's bill.";

export const outlineTitle = z.string().trim().min(1).max(MAX_TITLE);
export const outlineText = z.string().trim().min(1).max(MAX_TEXT);

const outlineFields = {
  canDo: outlineText.optional().meta({ description: "What someone can do after it" }),
  description: outlineText,
  title: outlineTitle,
};

export const lessonFields = z.strictObject({ ...outlineFields, ...writtenScreensFields });

export const chapterFields = z.strictObject({
  description: outlineText,
  lessons: z.array(lessonFields).min(1).max(MAX_LESSONS),
  title: outlineTitle,
});

/** Lessons the page has already, which a chapter takes in at a place among its new ones. */
const pickedRow = z.array(z.strictObject({ id: idSchema, position: z.int().min(0) }));

/**
 * `written` is every screen of a lesson the company sent whole. Without it our AI writes a team's
 * later, and a page's waits for the company.
 */
export const lessonRow = z.strictObject({
  ...outlineFields,
  id: idSchema,
  originalId: idSchema.optional(),
  skillId: idSchema,
  written: storedScreensSchema.optional(),
});

export const chapterRow = chapterFields.extend({
  id: idSchema,
  lessons: z.array(lessonRow),
  originalId: idSchema.optional(),
  picked: pickedRow.optional(),
});

const writtenListSchema = z.object(writtenScreensFields);

export type LessonRow = z.infer<typeof lessonRow>;
export type ChapterRow = z.infer<typeof chapterRow>;
export type LessonFields = z.infer<typeof lessonFields> & Pick<LessonRow, "originalId">;

type ChapterFields = Pick<ChapterRow, "description" | "originalId" | "picked" | "title"> & {
  lessons: LessonFields[];
};

export function toLessonFields({
  id: _id,
  skillId: _skillId,
  written,
  ...lesson
}: Omit<LessonRow, "id"> & { id?: string }): LessonFields {
  const { ideas, screens } = writtenListSchema.parse(written?.proposal ?? {});
  return { ...lesson, ...(ideas && { ideas }), ...(screens && { screens }) };
}

export function toChapterFields({ id: _id, lessons, ...chapter }: ChapterRow): ChapterFields {
  return { ...chapter, lessons: lessons.map((lesson) => toLessonFields(lesson)) };
}

/** Every row a lesson's screens point at. */
export function rowsNamedInLesson({ screens }: Pick<LessonFields, "screens">) {
  return screens && rowsNamedIn({ screens });
}

export function rowsNamedInChapter({ lessons }: Pick<ChapterFields, "lessons">) {
  return lessons.map((lesson) => rowsNamedInLesson(lesson));
}

type LessonReaders = {
  language: string;
  /** What the page's course is for; null for a team's or a job's. */
  page: AcademyCourseKind | null;
  scope: FixScope;
  targetLanguage: string | null;
  teamOnly: boolean;
};

type Allocated<Row> = { media: ContentFixMediaNeed[]; problems: string[]; row: Row };

export function toReaders(
  row: { language: string; targetLanguage: string | null; visibility: LibraryVisibility },
  { page, scope }: Pick<LessonReaders, "page" | "scope">,
): LessonReaders {
  const { language, targetLanguage, visibility } = row;
  return { language, page, scope, targetLanguage, teamOnly: visibility === "private" };
}

export function toPrepared<Row, Created>(
  { media, problems, row }: Allocated<Row>,
  toRow: (row: Row) => Created,
): { problem: string } | { media: ContentFixMediaNeed[]; row: Created } {
  return problems.length > 0 ? { problem: problems.join("\n") } : { media, row: toRow(row) };
}

/** Several lessons are drawn in one change, so each names its pictures after itself. */
function ownMedia({ media, written }: { media: ContentFixMediaNeed[]; written: StoredScreens }) {
  const toKey = (key: string) => `${written.id}:${key}`;

  return {
    media: media.map((need) => ({ ...need, key: toKey(need.key) })),
    written: {
      ...written,
      ...(written.mediaLinks && {
        mediaLinks: written.mediaLinks.map((link) => ({ ...link, key: toKey(link.key) })),
      }),
    },
  };
}

export async function writeLesson(
  db: TransactionClient,
  {
    allocated,
    fields: { ideas, screens, ...outline },
    ids,
    readers: { scope, teamOnly, ...language },
  }: {
    allocated?: StoredScreens;
    fields: LessonFields;
    ids: Pick<LessonRow, "id" | "skillId">;
    readers: LessonReaders;
  },
): Promise<Allocated<LessonRow>> {
  const row = { ...outline, ...ids };

  if (!screens) {
    const problems = ideas
      ? [`"${row.title}": ideas come with screens. Send both, or neither.`]
      : [];

    return { media: [], problems, row };
  }

  const lesson = toNewScreenLesson({ ...language, skillIds: [row.skillId], title: row.title });

  const { problems, written } = await resolveScreenList(db, {
    allocated,
    id: row.id,
    lesson,
    list: { ...(ideas && { ideas }), screens, version: 0 },
    scope,
    teamOnly,
    version: 1,
  });

  const own = ownMedia({ media: written.media, written: toStoredScreens(written, lesson.before) });

  return {
    media: own.media,
    problems: problems.map((problem) => `"${row.title}" ${problem}`),
    row: { ...row, written: own.written },
  };
}

function together<Row>(parts: readonly Allocated<Row>[]): Allocated<Row[]> {
  return {
    media: parts.flatMap(({ media }) => media),
    problems: parts.flatMap(({ problems }) => problems),
    row: parts.map(({ row }) => row),
  };
}

/** Each lesson has a row and a skill of its own, both named here. */
export async function allocateLessons(
  db: TransactionClient,
  {
    allocated,
    lessons,
    readers,
  }: { allocated?: readonly LessonRow[]; lessons: readonly LessonFields[]; readers: LessonReaders },
): Promise<Allocated<LessonRow[]>> {
  const ids = allocated ? [] : await newRowIds(db, lessons.length * 2);

  return together(
    await Promise.all(
      lessons.map((fields, index) => {
        const earlier = allocated?.[index];

        return writeLesson(db, {
          allocated: earlier?.written,
          fields,
          ids: {
            id: idSchema.parse(earlier?.id ?? ids[index * 2]),
            skillId: idSchema.parse(earlier?.skillId ?? ids[index * 2 + 1]),
          },
          readers,
        });
      }),
    ),
  );
}

export async function allocateChapters(
  db: TransactionClient,
  {
    allocated,
    chapters,
    readers,
  }: {
    allocated?: readonly ChapterRow[];
    chapters: readonly ChapterFields[];
    readers: LessonReaders;
  },
): Promise<Allocated<ChapterRow[]>> {
  const ids = allocated ? [] : await newRowIds(db, chapters.length);

  return together(
    await Promise.all(
      chapters.map(async (chapter, index) => {
        const lessons = await allocateLessons(db, {
          allocated: allocated?.[index]?.lessons,
          lessons: chapter.lessons,
          readers,
        });

        return {
          ...lessons,
          row: {
            ...chapter,
            id: idSchema.parse(allocated?.[index]?.id ?? ids[index]),
            lessons: lessons.row,
          },
        };
      }),
    ),
  );
}
