import { normalizeString } from "@zoonk/utils/string";
import { type LessonScreenKind, type LessonSpec } from "./lesson-spec-rules";

const TEACHING: ReadonlySet<LessonScreenKind> = new Set(["explanation", "workedExample"]);
const PRACTICE: ReadonlySet<LessonScreenKind> = new Set(["activity", "application", "check"]);

function hasKind({
  indexes,
  kinds,
  screens,
}: {
  indexes: readonly number[];
  kinds: ReadonlySet<LessonScreenKind>;
  screens: LessonSpec["screens"];
}): boolean {
  return indexes.some((index) => {
    const kind = screens[index]?.kind;
    return kind !== undefined && kinds.has(kind);
  });
}

/** The parts of the official text no screen of the plan teaches, or no question practices. */
export function findUntaughtParts({ curriculum, screens }: LessonSpec): string[] {
  if (!curriculum) {
    return [];
  }

  return curriculum.parts.flatMap(({ asks, code }, index) => {
    const planned = curriculum.coverage.filter(({ part }) => part === index);

    const isTaught = planned.some(({ taughtOn }) =>
      hasKind({ indexes: taughtOn, kinds: TEACHING, screens }),
    );

    const isPracticed = planned.some(({ practicedOn }) =>
      hasKind({ indexes: practicedOn, kinds: PRACTICE, screens }),
    );

    return isTaught && isPracticed ? [] : [`${code}: "${asks}"`];
  });
}

/**
 * A curriculum's item reaches its lessons through their skills, so a plan that merges, renames or
 * drops one leaves the item without a lesson.
 */
export function findDroppedSkills({
  asked,
  spec,
}: {
  asked: readonly string[];
  spec: LessonSpec;
}): string[] {
  if (!spec.curriculum) {
    return [];
  }

  const kept = new Set(spec.skills.map(({ name }) => normalizeString(name)));
  return asked.filter((skill) => !kept.has(normalizeString(skill)));
}

/** Two things that look alike in the pictures can't be told apart, so a child mixes them up. */
export function findSharedLooks({ curriculum }: LessonSpec): string[] {
  const looks = (curriculum?.things ?? []).map(({ look }) => normalizeString(look));
  return looks.filter((look, index) => looks.indexOf(look) !== index);
}
