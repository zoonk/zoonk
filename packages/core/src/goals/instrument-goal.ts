import "server-only";
import { type InstrumentId, instrumentIdSchema } from "../library/instruments/play-contract";
import { publishInstrumentCourse } from "../library/instruments/publish-instrument-course";
import { type CourseGoalOrigin } from "./_utils/create-goal-records";
import { type GoalDraft, isInstrumentDraft } from "./goal-contract";

/**
 * The instrument a draft is for. A card also names it in its details (`playsInstrument`): the store
 * builds up to v2.13.0 send those back whole and drop `instrument`, a field they don't know.
 */
export function readDraftInstrument(draft: GoalDraft): InstrumentId | null {
  const kept = instrumentIdSchema.safeParse(draft.details?.playsInstrument).data;
  return draft.instrument ?? (kept && isInstrumentDraft(draft) ? kept : null);
}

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
