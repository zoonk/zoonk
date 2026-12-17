import "server-only";
import { getStudyTimeZone } from "@/lib/learner/learner-clock";
import { getGoalPath } from "@zoonk/core/plans/get-goal-plan";
import { getGoalNext } from "@zoonk/core/stops/get-goal-next";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { hasSubjectPages } from "@zoonk/core/view-models/syllabus/subject-pages";
import { type PathSyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";

/** Only an exam's plan is drawn by its subjects, and only by the ones it studies. */
function toRevealedSubjects({
  goal,
  ...syllabus
}: PathSyllabusView): RevealedPlan["subjects"] | null {
  if (goal.kind !== "exam" || !hasSubjectPages({ goalKind: goal.kind, syllabus })) {
    return null;
  }

  return syllabus.subjects
    .filter(({ notPlannedReason }) => notPlannedReason === null || notPlannedReason === "missing")
    .map(({ chapters, key, name, shortName, topics }) => ({
      key,
      kind: topics.length > 0 ? "topics" : "chapters",
      name: shortName ?? name,
      names:
        topics.length > 0
          ? topics.map((topic) => topic.name)
          : chapters.map((chapter) => chapter.title),
    }));
}

/** Null when the plan can't be read. */
export async function readRevealedPlan(goalId: string): Promise<RevealedPlan | null> {
  const [path, next, syllabus] = await Promise.all([
    getGoalPath(goalId),
    getStudyTimeZone().then((timeZone) => getGoalNext({ goalId, timeZone })),
    getPathSyllabusView({ goalId }),
  ]);

  if (path.status !== "ready") {
    return null;
  }

  const { examDate, examDocument, notice, ready, stages } = path.plan;

  return {
    next: next.status === "ready" ? next.next : null,
    plan: { examDate, examDocument, notice, ready, stages },
    subjects: syllabus.status === "ready" ? toRevealedSubjects(syllabus.syllabus) : null,
  };
}
