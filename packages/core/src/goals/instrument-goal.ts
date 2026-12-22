import "server-only";
import { type InstrumentId } from "../library/instruments/play-contract";
import { publishInstrumentCourse } from "../library/instruments/publish-instrument-course";
import { type CourseGoalOrigin } from "./_utils/create-goal-records";
import { type GoalDraft } from "./goal-contract";

/**
 * The goal's draft on its instrument's course, which is written first when nobody started one in
 * that language. Null for an instrument Zoonk doesn't teach.
 */
export async function startOnInstrumentCourse(
  draft: GoalDraft & { instrument: InstrumentId },
): Promise<{ courseStart: CourseGoalOrigin; draft: GoalDraft } | null> {
  const { instrument, ...goal } = draft;
  const course = await publishInstrumentCourse({ instrument, language: goal.language });

  return (
    course && {
      courseStart: {
        country: null,
        courseId: course.courseId,
        details: { chapterId: null },
        instrument,
      },
      draft: { ...goal, primaryCourseId: course.courseId },
    }
  );
}
