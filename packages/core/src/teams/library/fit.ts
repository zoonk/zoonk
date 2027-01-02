import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type Reads } from "../access/open-door";
import { PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { type LibraryChapter, listGivableChapterIds } from "../trainings/find-library-chapters";

const shownShape = { picture: lessonIconSchema.nullable(), title: z.string() };

export const fitSchema = z.discriminatedUnion("kind", [
  z.object({
    ...shownShape,
    /** The ones of ours it was taken from, if it was. */
    chapterIds: z.array(uuidSchema()),
    kind: z.literal("yours"),
    trainingId: uuidSchema(),
  }),
  z.object({ ...shownShape, cardId: z.string(), kind: z.literal("law") }),
  z.object({
    ...shownShape,
    /** Where its page is. */
    chapterId: uuidSchema(),
    /** Everything of it that fits, which a course of the company's own may hold already. */
    chapterIds: z.array(uuidSchema()),
    /** What they need is that chapter, and not the course it's in. */
    isChapter: z.boolean(),
    kind: z.literal("library"),
  }),
]);

/** Something that's there already for what a team needs. */
export type Fit = z.output<typeof fitSchema>;

/** One of ours, or the company's own once it has all of what fits, whatever it's called now. */
export async function toLibraryFit(
  client: Reads<"teamsTrainings">,
  { chapter: { course, id, title }, isWhole }: { chapter: LibraryChapter; isWhole: boolean },
): Promise<Fit> {
  const chapterIds = isWhole ? await listGivableChapterIds(db, course.id) : [id];

  const taken = await client.query.teamsTrainings.findFirst({
    columns: { ...PICTURED_TRAINING, id: true, title: true },
    where: {
      editions: { chapterIds: { arrayContains: chapterIds }, courseId: course.id },
      state: "ready",
    },
  });

  if (taken) {
    const pictureOf = await readPictures([taken]);

    return {
      chapterIds,
      kind: "yours",
      picture: pictureOf(taken),
      title: taken.title,
      trainingId: taken.id,
    };
  }

  return {
    chapterId: id,
    chapterIds,
    isChapter: !isWhole,
    kind: "library",
    picture: null,
    title: isWhole ? course.title : title,
  };
}
