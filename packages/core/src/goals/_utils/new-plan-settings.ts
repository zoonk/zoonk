import { type GoalKind } from "@zoonk/db";
import { readStringArray } from "@zoonk/utils/json";
import { type ExamPageOrigin } from "./create-goal-records";

/** The plan holds the exam subjects a goal is for, where every read of the exam's subjects finds them. */
function toScopeSettings(value: unknown): { examSubjects?: string[] } {
  const subjects = readStringArray(value);
  return subjects.length > 0 ? { examSubjects: subjects } : {};
}

export function newPathSettings({
  examPage,
  examSubjects,
  kind,
}: {
  examPage?: ExamPageOrigin;
  examSubjects: unknown;
  kind: GoalKind;
}) {
  return {
    ...toScopeSettings(examSubjects),
    ...(examPage?.entry?.pick && { examChoices: [examPage.entry.pick] }),
    ...(kind === "language" && { stopsAtAim: true }),
  };
}
