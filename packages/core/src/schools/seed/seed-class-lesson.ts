import "server-only";
import { prisma } from "@zoonk/db";
import { writeSeedSchoolLibrary } from "@zoonk/db/prisma/seed";
import { playableStepInclude } from "../../lesson-player/_utils/lesson-rows";
import { loadPlayableSteps } from "../../lesson-player/_utils/load-playable-steps";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { workInSchool } from "../access/work-in-school";
import { toAskedQuestion } from "../work/asked-question";
import { pinLesson } from "../work/give-lesson";
import { toJson } from "../work/to-json";
import { seededClassId, seededId, seededPersonId, seededSubjectId } from "./seeded-ids";
import { type SeededAdult, type SeededSchool } from "./write-school";

/** A sixth grade's math class follows a course, and its teacher gave the first lesson. Returns what to practice it with. */
export async function seedClassLesson({
  className,
  school: { key },
  teacher,
}: {
  className: string;
  school: SeededSchool;
  teacher: SeededAdult["name"];
}): Promise<{ courseId: string; itemIds: string[]; lessonId: string; skillName: string }> {
  const { courseId, lessonId, ...practice } = await writeSeedSchoolLibrary(prisma);

  // The app's own reader is cached, which a script can't be.
  const lesson = await prisma.lesson.findUniqueOrThrow({
    include: {
      steps: { include: playableStepInclude, orderBy: { position: "asc" }, where: CURRENT_STEPS },
    },
    where: { id: lessonId },
  });

  const steps = await loadPlayableSteps({ lesson, rows: lesson.steps });
  const version = lesson.steps[0]?.version ?? 1;
  const classId = seededClassId(key, className);
  const classSubjectId = seededSubjectId(key, { name: className, subject: "math" });

  await workInSchool(seededId(key, "school"), async ({ db }) => {
    const { schoolClass } = await db.classSubject.update({
      data: { grades: [{ course: courseId, grade: "6" }] },
      include: { schoolClass: { include: { year: true } } },
      where: { id: classSubjectId },
    });

    await db.assignment.createMany({
      data: {
        classId,
        classSubjectId,
        content: toJson({ questions: steps.flatMap((step) => toAskedQuestion(step) ?? []) }),
        givenById: seededPersonId(key, teacher),
        id: seededId(key, "assignment", "first lesson"),
        kind: "lesson",
        lessonId,
        lessonVersion: version,
      },
      skipDuplicates: true,
    });

    await pinLesson({ db, lessonId, until: schoolClass.year.endsOn, version });
  });

  return { ...practice, courseId, lessonId };
}
