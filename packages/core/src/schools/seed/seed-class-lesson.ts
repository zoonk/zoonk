import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { writeSeedSchoolLibrary } from "@zoonk/db/seed";
import { playableStepInclude } from "../../lesson-player/_utils/lesson-rows";
import { loadPlayableSteps } from "../../lesson-player/_utils/load-playable-steps";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { workInSchool } from "../access/work-in-school";
import { listAskedQuestions } from "../work/asked-question";
import { pinLesson } from "../work/give-lesson";
import { toJson } from "../work/to-json";
import { writeRatioScreens } from "./seed-units";
import { seededClassId, seededId, seededPersonId, seededSubjectId } from "./seeded-ids";
import { type SeededAdult, type SeededSchool } from "./write-school";

/** A class whose teacher gave it this lesson, at the version it has now. */
export async function giveSeedLesson({
  className,
  courseId,
  grade,
  lessonId,
  name,
  school: { key },
  subject,
  teacher,
}: {
  className: string;
  /** Only where the class follows no curriculum, whose own course it would have. */
  courseId?: string;
  grade: string;
  lessonId: string;
  /** Tells what was given apart from what else this class has. */
  name: string;
  school: SeededSchool;
  subject: string;
  teacher: SeededAdult["name"];
}): Promise<void> {
  // The app's own reader is cached, which a script can't be.
  const lesson = foundRow(
    await db.query.lessons.findFirst({
      where: { id: lessonId },
      with: {
        steps: { ...playableStepInclude, orderBy: { position: "asc" }, where: CURRENT_STEPS },
      },
    }),
  );

  const steps = await loadPlayableSteps({ lesson, rows: lesson.steps });
  const version = lesson.steps[0]?.version ?? 1;
  const classId = seededClassId(key, className);
  const classSubjectId = seededSubjectId(key, { name: className, subject });

  await workInSchool(seededId(key, "school"), async ({ db: client }) => {
    if (courseId) {
      await client
        .update(tables.classSubjects)
        .set({ grades: [{ course: courseId, grade }] })
        .where(eq(tables.classSubjects.id, classSubjectId));
    }

    const { year } = await client.query.schoolClasses
      .findFirst({ where: { id: classId }, with: { year: true } })
      .then(foundRow);

    await client
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId,
        content: toJson({ questions: steps.flatMap((step) => listAskedQuestions(step)) }),
        givenById: seededPersonId(key, teacher),
        id: seededId(key, "assignment", name),
        kind: "lesson",
        lessonId,
        lessonVersion: version,
      })
      .onConflictDoNothing();

    await pinLesson({ db: client, lessonId, version, yearEnds: year.endsOn });
  });
}

/** A sixth grade's math class whose teacher gave the first lesson. Returns what to practice it with. */
export async function seedClassLesson({
  className,
  school,
  teacher,
}: {
  className: string;
  school: SeededSchool;
  teacher: SeededAdult["name"];
}): Promise<{ courseId: string; itemIds: string[]; lessonId: string; skillName: string }> {
  const { courseId, lessonId, ...practice } = await writeSeedSchoolLibrary(db);
  await writeRatioScreens(lessonId);

  await giveSeedLesson({
    className,
    grade: "6",
    lessonId,
    name: "first lesson",
    school,
    subject: "math",
    teacher,
  });

  return { ...practice, courseId, lessonId };
}
