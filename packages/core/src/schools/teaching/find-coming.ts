import { type ComingLesson } from "./get-plan-list";

/** What a class would do then. One that stands for all of a class's subjects takes the first with something. */
export function findComing(
  coming: readonly ComingLesson[],
  {
    classId,
    classSubjectId,
    day,
    sessionSlot,
  }: { classId: string; classSubjectId: string | null; day: string; sessionSlot: number },
): ComingLesson | null {
  const found =
    classSubjectId === null
      ? coming.find((one) => one.classId === classId && one.time?.day === day && one.lesson)
      : coming.find(
          (one) =>
            one.classSubjectId === classSubjectId &&
            one.time?.day === day &&
            one.time.slot === sessionSlot,
        );

  return found ?? null;
}
