import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { readCurrentLessonVersion } from "../../library/lessons/lesson-versions";
import { isSharedLesson, readLessonStage } from "../../library/lessons/read-lesson-stage";
import { defineSchoolRead } from "../access/define-school-capability";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { loadGivenLesson } from "../work/given-lesson";
import { readClassToGive } from "../work/given-to";
import { isOldEnough } from "../work/old-enough";
import { showGivenLesson } from "../work/start-lesson";

/**
 * A lesson of Zoonk's own library, open to everyone as it is on zoonk.com, for a wall anyone can look at. Null
 * for one that somebody keeps to themselves.
 */
export async function loadBoardLesson({
  lessonId,
  version,
}: {
  lessonId: string;
  version: number;
}): Promise<PlayableLibraryLesson | null> {
  const [isShared, lesson] = await Promise.all([
    isSharedLesson(lessonId),
    loadGivenLesson({ lessonId, version }),
  ]);

  // Every screen that shows this version has its choices in one order, the teacher's phone and the wall.
  return isShared && lesson
    ? showGivenLesson({ enrollmentId: lessonId, lesson, round: version })
    : null;
}

/** A lesson written for older readers never goes on a younger class's board, nor any in a year that's over. */
export async function readClassForLesson({
  classId,
  db,
  now,
  school,
  stage,
}: Parameters<typeof readClassToGive>[0] & { stage: ContentStage | null }) {
  const { ageOf, isYearOpen, schoolClass } = await readClassToGive({ classId, db, now, school });
  const ages = schoolClass.gradeKeys.map((grade) => ageOf(grade));

  return isYearOpen && ages.every((age) => age !== null && isOldEnough({ age, stage }))
    ? schoolClass
    : null;
}

const boardLessonSchema = z.object({
  classId: z.string(),
  className: z.string(),
  lesson: z.custom<PlayableLibraryLesson>(),
  version: z.int(),
});

export type BoardLesson = z.output<typeof boardLessonSchema>;

/** A lesson a teacher goes through with the class on its board, one screen at a time. */
export const seeBoardLesson = defineSchoolRead({
  area: "teaching",
  forChangers: true,
  input: z.strictObject({ classSubjectId: uuidSchema(), lessonId: uuidSchema() }),
  load: async ({ lessonId }) => {
    const [stage, version] = await Promise.all([
      readLessonStage(lessonId),
      readCurrentLessonVersion(lessonId),
    ]);

    const lesson = version ? await loadBoardLesson({ lessonId, version }) : null;
    return lesson && version ? { lesson, stage, version } : null;
  },
  name: "seeBoardLesson",
  output: boardLessonSchema.nullable(),
  run: async ({ db, loaded, now, school, target }) => {
    const { classId } = target;

    if (!classId || !loaded) {
      return null;
    }

    const { lesson, stage, version } = loaded;
    const schoolClass = await readClassForLesson({ classId, db, now, school, stage });
    return schoolClass && { classId, className: schoolClass.name, lesson, version };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

export async function getBoardLesson({
  classSubjectId,
  lessonId,
}: {
  classSubjectId: string;
  lessonId: string;
}): Promise<SchoolAnswer<BoardLesson | null>> {
  "use cache: private";

  return askSchool(seeBoardLesson, { classSubjectId, lessonId });
}
