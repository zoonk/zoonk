import "server-only";
import { db } from "@zoonk/db";
import { COURSE_PRODUCT_SELECT } from "../products/course-product";

export function readLessonForSpec(lessonId: string) {
  return db.query.lessons
    .findFirst({
      columns: { spec: false, summary: false },
      where: { id: lessonId },
      with: {
        homeChapter: {
          with: {
            homeCourse: {
              columns: { audience: true, country: true, id: true, title: true },
              with: {
                ...COURSE_PRODUCT_SELECT.with,
                organization: { columns: { kind: true, name: true } },
              },
            },
          },
        },
        skills: {
          orderBy: { createdAt: "asc" },
          with: {
            skill: { columns: { audience: true, country: true, identityKey: true, name: true } },
          },
        },
      },
    })
    .then((row) => row ?? null);
}

export type LessonForSpec = NonNullable<Awaited<ReturnType<typeof readLessonForSpec>>>;
