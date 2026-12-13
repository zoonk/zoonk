import { type GoalKind } from "@zoonk/db";
import { readStringArray } from "@zoonk/utils/json";

/** The plan holds the exam subjects a goal is for, where every read of the exam's subjects finds them. */
function toScopeSettings(value: unknown): { examSubjects?: string[] } {
  const subjects = readStringArray(value);
  return subjects.length > 0 ? { examSubjects: subjects } : {};
}

export function newPathSettings({ examSubjects, kind }: { examSubjects: unknown; kind: GoalKind }) {
  return { ...toScopeSettings(examSubjects), ...(kind === "language" && { stopsAtAim: true }) };
}
