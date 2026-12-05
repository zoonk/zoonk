import { type BuildPlanInput } from "./build-plan";
import { type QueueUnit } from "./plan-units";
import { OPEN_TOPICS, type TalkFirst } from "./topic-rotation";

/**
 * A conversation-focused plan's talk-first order. A plan following a course lets a spoken situation
 * pass only the topics it would run beside anyway, so the course's chapters keep their order.
 */
export function getTalkFirst({
  carried,
  input,
}: {
  carried: readonly QueueUnit[];
  input: BuildPlanInput;
}): TalkFirst | undefined {
  if (!input.spokenSkillIds) {
    return undefined;
  }

  const followsCourse =
    input.goal.targetDate === null && input.lessons.some((lesson) => lesson.courseOrder);

  const studied = input.items.filter((item) => item.kind === "lesson" && item.status === "done");

  return {
    bands: input.bands ?? new Map(),
    reach: followsCourse ? OPEN_TOPICS - 1 : Infinity,
    spokenSkillIds: input.spokenSkillIds,
    startLessonId: input.startLessonId ?? null,
    startedSkillIds: new Set(
      [...studied, ...carried].flatMap((unit) => (unit.skillId ? [unit.skillId] : [])),
    ),
  };
}
