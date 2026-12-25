import {
  type CourseFormat,
  type GoalKind,
  type TransactionClient,
  foundRow,
  tables,
} from "../../index";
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
  db,
}: {
  courses: readonly SeedCourse[];
  now: Date;
  db: TransactionClient;
}): Promise<void> {
  const user = { emailVerified: true, name: "Course Follower", role: "member" };

  const { id: userId } = foundRow(
    await db
      .insert(tables.users)
      .values({ ...user, email: COURSE_FOLLOWER_EMAIL })
      .onConflictDoUpdate({ set: user, target: tables.users.email })
      .returning(),
  );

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

        return db
          .insert(tables.goals)
          .values({ id, ...data })
          .onConflictDoUpdate({ set: data, target: tables.goals.id })
          .returning()
          .then(foundRow);
      }),
    ),
  );
}
