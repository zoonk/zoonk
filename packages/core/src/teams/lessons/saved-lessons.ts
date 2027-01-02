import "server-only";
import { type Filter, type TransactionClient, desc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineOwnChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type OwnDb } from "../access/own-db";
import { readLessonPictures } from "../pictures/lesson-pictures";
import { type Given, findGiven, getGivenId, outlineCourses } from "./given";
import { openForChange } from "./play-lesson";

/** Their own, and closed with the course: nobody at the company learns of it, and nothing goes to their own Zoonk. */
export const saveGivenLesson = defineOwnChange({
  input: z.strictObject({ givenId: uuidSchema(), lessonId: uuidSchema(), saved: z.boolean() }),
  name: "saveGivenLesson",
  output: z.object({ saved: z.boolean() }),
  run: async ({ db, ...asking }, { givenId, lessonId, saved }) => {
    const { training } = await openForChange({ ...asking, db }, { givenId, lessonId });
    const named = { lessonId, trainingId: training.id } satisfies Filter<"teamsSavedLessons">;

    if (saved) {
      await db.insert(tables.teamsSavedLessons).values([named]).onConflictDoNothing();
    } else {
      await db.delete(tables.teamsSavedLessons).where(matching.teamsSavedLessons(named));
    }

    return { saved };
  },
});

export const savedLessonSchema = z.object({
  courseTitle: z.string(),
  givenId: uuidSchema(),
  lessonId: uuidSchema(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
});

/** By what they have there now: the work that's open, else the last one they finished, else the open course. */
async function findCourses(db: OwnDb, trainingIds: readonly string[]): Promise<Given[]> {
  const works = await db.query.teamsWorks.findMany({
    orderBy: { id: "desc" },
    where: { kind: "training", trainingId: { in: [...trainingIds] } },
  });

  const found = await Promise.all(
    trainingIds.map((trainingId) => {
      const theirs = works.filter((work) => work.trainingId === trainingId);
      const work = theirs.find(({ doneOn }) => doneOn === null) ?? theirs[0];
      return findGiven(db, work?.id ?? trainingId);
    }),
  );

  return found.filter((given) => given !== null);
}

/** Newest first. One of a course that isn't theirs anymore waits, unseen, for the day it is again. */
export async function listSavedLessons({
  client,
  db,
  organizationId,
}: {
  client: TransactionClient;
  db: OwnDb;
  organizationId: string;
}): Promise<z.output<typeof savedLessonSchema>[]> {
  const saved = await db.query.teamsSavedLessons.findMany({
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
  });

  if (saved.length === 0) {
    return [];
  }

  const given = await findCourses(db, [...new Set(saved.map(({ trainingId }) => trainingId))]);
  const courses = await outlineCourses({ client, db, organizationId }, given);

  const pictureOf = await readLessonPictures(saved.map(({ lessonId }) => lessonId));

  return saved.flatMap(({ lessonId, trainingId }) => {
    const course = courses.find((one) => one?.training.id === trainingId);
    const lesson = course?.lessons.find(({ id }) => id === lessonId);

    return course && lesson
      ? [
          {
            courseTitle: course.title,
            givenId: getGivenId(course),
            lessonId,
            picture: pictureOf(lessonId),
            title: lesson.title,
          },
        ]
      : [];
  });
}
