import "server-only";
import { db } from "@zoonk/db";

export function findStartableCourse({ courseId, userId }: { courseId: string; userId: string }) {
  return db.query.courses
    .findFirst({
      columns: {
        audience: true,
        country: true,
        familyId: true,
        format: true,
        id: true,
        instrument: true,
        language: true,
        targetLanguage: true,
        title: true,
        userId: true,
        visibility: true,
      },
      where: {
        OR: [
          { isPublished: true, visibility: "public" },
          // Before anyone outlined it (`isListingCourse`).
          { listsCourses: true, visibility: "public" },
          { userId, visibility: "private" },
        ],
        id: courseId,
      },
    })
    .then((row) => row ?? null);
}
