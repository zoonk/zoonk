import { getClassPath, getClassPlanPath, getNewPlanPath, getPlanPath } from "@/lib/school-paths";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";

/** Its plan, the page that plans it, or where the class's plans are when nothing says what comes next. */
export function getLessonPath({
  classId,
  classSubjectId,
  gradeKey,
  isOneOfSeveral,
  lesson,
  time,
}: ComingLesson): string {
  if (lesson?.planId) {
    return getPlanPath(lesson.planId);
  }

  if (lesson && time) {
    return getNewPlanPath({
      day: time.day,
      gradeKey: isOneOfSeveral ? gradeKey : null,
      itemId: lesson.itemId,
      slot: time.slot,
      subjectId: classSubjectId,
    });
  }

  return time
    ? getClassPlanPath(classId, {
        gradeKey: isOneOfSeveral ? gradeKey : null,
        subjectId: classSubjectId,
      })
    : getClassPath(classId, classSubjectId, isOneOfSeveral ? gradeKey : null);
}
