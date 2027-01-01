import { useExtracted } from "next-intl";

/** What was done with a class's plans, its courses and a school's own lessons. */
export function useTeachingHistoryWords(): Partial<Record<string, string>> {
  const t = useExtracted();
  const plan = t("Lesson plan");

  return {
    answerNewerPlan: plan,
    answerPlan: t("Lesson plan read"),
    askOwnLessonAgain: t("Lessons from a file"),
    askQuestions: t("Questions made"),
    changeClassPlan: plan,
    changePlanLinks: plan,
    giveCourseToClass: t("Course given"),
    giveCourseToGrade: t("Course given"),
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
