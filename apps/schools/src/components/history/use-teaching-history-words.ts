import { useExtracted } from "next-intl";

/** What was done with a class's plans, its courses and a school's own lessons. */
export function useTeachingHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();
  const plan = t("Lesson plan");

  const path = t({
    description:
      "[history] Some students of a class were given learning paths, or one was changed.",
    message: "Learning path",
  });

  return {
    addToPath: path,
    answerNewerPlan: plan,
    answerPlan: t("Lesson plan read"),
    askForLessons: t("Lessons asked for"),
    askOwnLessonAgain: t("Lessons from a file"),
    askQuestions: t("Questions made"),
    changeClassPlan: plan,
    changePlanLinks: plan,
    giveCourseToClass: t("Course given"),
    giveCourseToGrade: t("Course given"),
    givePaths: path,
    keepOwnLessons: t("Lessons from a file"),
    movePlan: plan,
    planOwnTopic: plan,
    removePlan: plan,
    savePlans: plan,
    sendPlans: plan,
    takeCourseFromClass: t("Course taken back"),
    takeCourseFromGrade: t("Course taken back"),
    undoPlanChange: plan,
    writePlanWords: plan,
  };
}
