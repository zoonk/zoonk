import "server-only";
import { db } from "@zoonk/db";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { getString } from "@zoonk/utils/json";
import { loadCurrentLanguageLevel } from "../language/levels/current-language-level";
import { type SkillTestTarget } from "./skill-test-contract";

async function findLanguageLevel({
  targetLanguage,
  userId,
}: {
  targetLanguage: string;
  userId: string;
}) {
  const goal = await db.query.goals.findFirst({
    orderBy: { createdAt: "desc" },
    where: { kind: "language", targetLanguage, userId },
  });

  // Half levels, such as "B1+", are tested at the whole one.
  const level =
    goal && ((await loadCurrentLanguageLevel(goal)) ?? getString(goal.details, "level"));

  return CEFR_LEVELS.find((whole) => level?.startsWith(whole)) ?? null;
}

async function findCourseLevel({ courseIds, userId }: { courseIds: string[]; userId: string }) {
  const last = await db.query.planItems.findFirst({
    columns: {},
    orderBy: { completedAt: "desc" },
    where: {
      chapter: { courses: { courseId: { in: courseIds } } },
      completedAt: { isNotNull: true },
      plan: { goal: { userId } },
    },
    with: {
      chapter: {
        columns: {},
        with: {
          courses: {
            columns: { courseId: true, level: true },
            where: { courseId: { in: courseIds } },
          },
        },
      },
    },
  });

  return last?.chapter?.courses[0] ?? null;
}

/** Of the levels a skill is tested at, the one they last studied here. */
export async function findStudiedLevel({
  targets,
  userId,
}: {
  targets: readonly SkillTestTarget[];
  userId: string;
}): Promise<SkillTestTarget | null> {
  const language = targets.find((target) => target.kind === "languageLevel");

  if (language) {
    const level = await findLanguageLevel({ targetLanguage: language.targetLanguage, userId });

    return (
      targets.find((target) => target.kind === "languageLevel" && target.level === level) ?? null
    );
  }

  const courseIds = [
    ...new Set(targets.flatMap((target) => (target.kind === "course" ? target.courseId : []))),
  ];

  const studied = await findCourseLevel({ courseIds, userId });

  return (
    targets.find(
      (target) =>
        target.kind === "course" &&
        target.courseId === studied?.courseId &&
        target.courseLevel === studied.level,
    ) ?? null
  );
}
