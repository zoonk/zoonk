import { getLessonPath, getPracticePath } from "./school-paths";
import { toQuery } from "./to-query";

export type PathsFor = {
  classId: string;
  classSubjectId?: string;
  /** Everybody who needs a hand when it's left out. */
  personIds?: readonly string[];
  /** What the paths are for. Left out, it's what each of them needs first. */
  skillId?: string;
};

/** The learning paths a class's students could be given, to look at, change and give. */
export function getPathsPath({ classId, classSubjectId, personIds, skillId }: PathsFor) {
  return `/classes/${classId}/paths${toQuery({
    for: personIds?.length ? personIds.join(",") : undefined,
    skill: skillId,
    subject: classSubjectId,
  })}` as const;
}

/** One skill of one student, with what they said about it. */
export function getStudentSkillPath({ personId, skillId }: { personId: string; skillId: string }) {
  return `/people/${personId}/skills/${skillId}` as const;
}

/** What a student opens of a path: a lesson or a practice. */
export function getStopPath({
  assignmentId,
  kind,
}: {
  assignmentId: string;
  kind: "lesson" | "practice";
}) {
  return kind === "practice" ? getPracticePath(assignmentId) : getLessonPath(assignmentId);
}
