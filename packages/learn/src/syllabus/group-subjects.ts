import { type SyllabusSubject } from "./syllabus-types";

type GroupableSubject = Pick<SyllabusSubject, "group" | "name"> &
  Partial<Pick<SyllabusSubject, "extra" | "shortName">>;

export type SubjectGroup<Subject extends GroupableSubject = SyllabusSubject> = {
  extra: boolean;
  name: string | null;
  subjects: Subject[];
};

const EXTRA_KEY = "extra";
const UNGROUPED_KEY = "ungrouped";

function getGroupKey(subject: GroupableSubject, modules: boolean): string {
  if (subject.extra) {
    return EXTRA_KEY;
  }

  if ((modules && !("choice" in subject)) || subject.group === null) {
    return UNGROUPED_KEY;
  }

  return `notice:${subject.group}`;
}

function getGroupRank(key: string): number {
  if (key === UNGROUPED_KEY) {
    return 0;
  }

  return key === EXTRA_KEY ? 2 : 1;
}

/** A test of its own at the top of the list would say its name twice. */
function repeatsName<Subject extends GroupableSubject>([subject, ...others]: Subject[]): boolean {
  return others.length === 0 && (subject?.shortName ?? subject?.name) === subject?.group;
}

/**
 * Subjects with no heading lead, so none reads as part of the group above it; then the notice's
 * groups in their order, or one run of modules; then what the exam doesn't test.
 */
export function groupSubjects<Subject extends GroupableSubject>(
  subjects: readonly Subject[],
  { modules }: { modules: boolean },
): SubjectGroup<Subject>[] {
  const keys = [...new Set(subjects.map((subject) => getGroupKey(subject, modules)))].toSorted(
    (first, second) => getGroupRank(first) - getGroupRank(second),
  );

  return keys.map((key, index) => {
    const inGroup = subjects.filter((subject) => getGroupKey(subject, modules) === key);

    const named =
      key !== EXTRA_KEY && key !== UNGROUPED_KEY && !(index === 0 && repeatsName(inGroup));

    return {
      extra: key === EXTRA_KEY,
      name: named ? (inGroup[0]?.group ?? null) : null,
      subjects: inGroup,
    };
  });
}
