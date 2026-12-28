import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { type JobPlace } from "@zoonk/core/schools/roles/job-places";
import { type SchoolJob } from "@zoonk/core/schools/roles/jobs";

/** Every subject of a class that names nobody else, as one of the choices. */
export const EVERY_SUBJECT = "every";

/** One subject and the classes somebody has it in. Nothing is picked for them, so `subject` starts empty. */
export type TeachingGroup = { classIds: string[]; id: string; subject: string };

export function addGroup(): TeachingGroup {
  return { classIds: [], id: crypto.randomUUID(), subject: "" };
}

/** The classes a subject is taught in. */
export function listClassesOf(
  choices: readonly TeachingChoice[],
  subject: string,
): readonly TeachingChoice[] {
  return subject === EVERY_SUBJECT
    ? choices
    : choices.filter(({ subjects }) => subjects.some(({ key }) => key === subject));
}

/** The classes picked with a subject: with one there's nothing to choose. */
export function pickOnlyClass(choices: readonly TeachingChoice[], subject: string): string[] {
  const classes = listClassesOf(choices, subject);
  return classes.length === 1 ? classes.map(({ id }) => id) : [];
}

/** What's saved, or null while something is still to pick. */
export function toPlaces(
  choices: readonly TeachingChoice[],
  groups: readonly TeachingGroup[],
): JobPlace[] | null {
  if (groups.some(({ classIds, subject }) => subject === "" || classIds.length === 0)) {
    return null;
  }

  return groups.flatMap(({ classIds, subject }) =>
    classIds.flatMap((classId): JobPlace[] => {
      if (subject === EVERY_SUBJECT) {
        return [{ classId, classSubjectId: null }];
      }

      const own = choices.find(({ id }) => id === classId)?.subjects;
      const found = own?.find(({ key }) => key === subject);
      return found ? [{ classId, classSubjectId: found.id }] : [];
    }),
  );
}

/** What somebody has now, to change it. */
export function toGroups(
  choices: readonly TeachingChoice[],
  jobs: readonly SchoolJob[],
): TeachingGroup[] {
  const places = jobs.flatMap(({ class: ofClass, subject }) => {
    const own = choices.find(({ id }) => id === ofClass?.id);
    const key = subject ? own?.subjects.find(({ id }) => id === subject.id)?.key : EVERY_SUBJECT;
    return own && key ? [{ classId: own.id, key }] : [];
  });

  const bySubject = [...Map.groupBy(places, ({ key }) => key)];

  return bySubject.length > 0
    ? bySubject.map(([subject, of]) => ({
        ...addGroup(),
        classIds: of.map(({ classId }) => classId),
        subject,
      }))
    : [addGroup()];
}
