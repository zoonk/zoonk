import "server-only";
import { prisma } from "@zoonk/db";
import { writeSeedTraining } from "@zoonk/db/prisma/seed";
import { giveSchoolCertificate } from "../../certificates/give-school-certificate";
import { loadCourseUnits } from "../../library/courses/load-course-lessons";
import { workInSchool } from "../access/work-in-school";
import { seededId, seededPersonId } from "./seeded-ids";
import { type SeededAdult } from "./write-school";

const SECONDS_PER_MINUTE = 60;

export type SeededTraining = {
  course: "check-in-class:en" | "check-in-class:pt" | "teach-fractions:en" | "teach-fractions:pt";
  key: string;
  /** How long each lesson they did took. Doing all of them ends the course. */
  minutes: number[];
  who: SeededAdult["name"];
};

/** Zoonk's courses for teachers, and what some of these teachers did of them. */
export async function seedTraining(taken: readonly SeededTraining[]): Promise<void> {
  const courses = await writeSeedTraining(prisma);
  const now = new Date();

  for (const { course: courseKey, key, minutes, who } of taken) {
    const { courseId = "", lessonIds = [] } = courses.get(courseKey) ?? {};

    // oxlint-disable-next-line no-await-in-loop -- A database has few connections, and the rest of the seed waits for them.
    const [course, units] = await Promise.all([
      prisma.course.findUniqueOrThrow({ where: { id: courseId } }),
      loadCourseUnits(courseId),
    ]);

    const personId = seededPersonId(key, who);

    // oxlint-disable-next-line no-await-in-loop -- The same.
    await workInSchool(seededId(key, "school"), async ({ db, school }) => {
      const done = lessonIds.slice(0, minutes.length);

      await db.trainingLesson.createMany({
        data: done.map((lessonId, index) => ({
          courseId,
          finishedAt: now,
          lessonId,
          personId,
          seconds: (minutes[index] ?? 0) * SECONDS_PER_MINUTE,
          version: 1,
        })),
        skipDuplicates: true,
      });

      if (done.length < lessonIds.length) {
        return;
      }

      await giveSchoolCertificate(db, {
        completedOn: now,
        course,
        details: {
          category: "math",
          lessonsStudied: done.length,
          minutes: minutes.reduce((sum, one) => sum + one, 0),
          topics: units?.units.map(({ title }) => title) ?? [],
        },
        holder: { id: personId, publicName: who.join(" ") },
        issuer: { id: school.id, name: school.name },
        now,
      });
    });
  }
}
