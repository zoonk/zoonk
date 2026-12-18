import {
  type CourseFormat,
  type GoalKind,
  type PrismaClient,
} from "../../../generated/prisma/client";
import { seedId } from "../_utils/seed-id";
import { libraryIds } from "./library-ids";
import { type SeedCourse } from "./types";

export const COURSE_FOLLOWER_EMAIL = "course-follower@zoonk.test";

function getGoalKind(format: CourseFormat): GoalKind {
  if (format === "language" || format === "exam") {
    return format;
  }

  return "learn";
}

/**
 * "Try a lesson" offers the courses goals followed lately, and E2E seeds the Library without its
 * demo learners. The goals are archived, so no daily job works on them.
 */
export async function writeCourseFollowers({
  courses,
  now,
  prisma,
}: {
  courses: readonly SeedCourse[];
  now: Date;
  prisma: PrismaClient;
}): Promise<void> {
  const user = { emailVerified: true, name: "Course Follower", role: "member" };

  const { id: userId } = await prisma.user.upsert({
    create: { ...user, email: COURSE_FOLLOWER_EMAIL },
    update: user,
    where: { email: COURSE_FOLLOWER_EMAIL },
  });

  await Promise.all(
    courses.flatMap((course) =>
      course.languages.map((language) => {
        const id = seedId(`course-follower:${course.key}:${language}`);
        const title = course.title.in(language);

        const data = {
          createdAt: now,
          displayName: title,
          kind: getGoalKind(course.format),
          language,
          planRevealedAt: now,
          primaryCourseId: libraryIds.course(course.key, language),
          prompt: title,
          status: "archived" as const,
          subjectIsDiscipline: false,
          targetLanguage: course.targetLanguage ?? null,
          title,
          userId,
        };

        return prisma.goal.upsert({ create: { id, ...data }, update: data, where: { id } });
      }),
    ),
  );
}
