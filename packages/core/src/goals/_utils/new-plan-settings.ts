import { type GoalKind } from "@zoonk/db";

/** The plan holds the exam subjects a goal is for, where every read of the exam's subjects finds them. */
function toScopeSettings(value: unknown): { examSubjects?: string[] } {
  const subjects = Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
  return subjects.length > 0 ? { examSubjects: subjects } : {};
}

export function newPathSettings({ examSubjects, kind }: { examSubjects: unknown; kind: GoalKind }) {
  return { ...toScopeSettings(examSubjects), ...(kind === "language" && { stopsAtAim: true }) };
}
