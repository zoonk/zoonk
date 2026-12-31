import { z } from "zod";

const lessonSchema = z.object({
  canDo: z.string(),
  description: z.string(),
  estimatedMinutes: z.number(),
  /** Its identity in the Library. */
  skills: z.array(z.string()),
  title: z.string(),
});

/** A lesson a language chapter closes with. What it holds is chosen when it's written. */
const closingLessonSchema = lessonSchema.pick({ canDo: true, description: true, title: true });

const toolSchema = z.object({ essential: z.boolean(), name: z.string() });

export const chapterSchema = z.object({
  description: z.string(),
  lessons: z.array(lessonSchema),
  objectives: z.array(z.string()),
  skillKeys: z.array(z.string()),
  title: z.string(),
  /** `essential` when practicing the chapter needs it. */
  tools: z.array(toolSchema),
});

/** Every chapter of a language course ends by playing its whole situation. */
const languageChapterSchema = chapterSchema.extend({ scene: closingLessonSchema });

/** Where the language's script is new to its readers, its first chapters teach reading before that. */
const readingChapterSchema = languageChapterSchema.extend({
  reading: closingLessonSchema.nullable(),
});

/** A script with no last sign to teach, such as Chinese, is read in every chapter. */
const alwaysReadingChapterSchema = languageChapterSchema.extend({ reading: closingLessonSchema });

export type RawOutlineChapter = z.infer<typeof chapterSchema> &
  Partial<Pick<z.infer<typeof readingChapterSchema>, "reading" | "scene">>;

/** What a chapter's writer can answer: a language's chapters close with lessons of their own. */
export function toChapterSchema({
  readingChapters,
  scene,
}: {
  readingChapters: number;
  scene: boolean;
}) {
  if (!scene) {
    return chapterSchema;
  }

  if (readingChapters <= 0) {
    return languageChapterSchema;
  }

  return Number.isFinite(readingChapters) ? readingChapterSchema : alwaysReadingChapterSchema;
}
