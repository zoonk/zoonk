/** Why something is offered: it was just taught, some students are stuck on it, or it's what comes next. */
type Because = "next" | "stuck" | "taught";

/** One thing to offer a class first. Nobody named is everybody. */
export type Guess = { because: Because; personIds: string[] } & (
  | { kind: "lesson"; lessonId: string }
  | { kind: "practice"; skillId: string }
);

/** A topic of the class's last lesson with its teacher, with what we have on it, in teaching order. */
export type TaughtTopic = { lessonIds: readonly string[]; skillIds: readonly string[] };

function guessTaught({
  askable,
  given,
  topic: { lessonIds, skillIds },
}: {
  askable: ReadonlySet<string>;
  given: { lessonIds: ReadonlySet<string>; skillIds: ReadonlySet<string> };
  topic: TaughtTopic;
}): Guess[] {
  // Its practice was given already, so the topic had its turn.
  if (skillIds.some((id) => given.skillIds.has(id))) {
    return [];
  }

  const skillId = skillIds.find((id) => askable.has(id));

  if (skillId) {
    return [{ because: "taught", kind: "practice", personIds: [], skillId }];
  }

  const lessonId = lessonIds.find((id) => !given.lessonIds.has(id));
  return lessonId ? [{ because: "taught", kind: "lesson", lessonId, personIds: [] }] : [];
}

/**
 * What a teacher most likely wants to give now: practice on what was just taught, or its lesson when there's no
 * question about it. Then practice for whoever is stuck, one group at a time, and then the course's next lesson.
 * It's never something the whole class already has. Nothing when there's no telling.
 */
export function pickGuesses({
  askable,
  given,
  groups,
  nextLessonId,
  taught,
}: {
  /** The skills with a question for students this old. */
  askable: ReadonlySet<string>;
  /** What the whole class was given. */
  given: { lessonIds: readonly string[]; skillIds: readonly string[] };
  /** Who's stuck on the same thing, those to help first at the start. */
  groups: readonly { personIds: string[]; skillId: string }[];
  nextLessonId: string | null;
  taught: readonly TaughtTopic[];
}): Guess[] {
  const has = { lessonIds: new Set(given.lessonIds), skillIds: new Set(given.skillIds) };
  const [justTaught] = taught.flatMap((topic) => guessTaught({ askable, given: has, topic }));

  if (justTaught) {
    return [justTaught];
  }

  const stuck = groups
    .filter(({ skillId }) => askable.has(skillId))
    .map(({ personIds, skillId }): Guess => ({
      because: "stuck",
      kind: "practice",
      personIds,
      skillId,
    }));

  if (stuck.length > 0) {
    return stuck;
  }

  return nextLessonId
    ? [{ because: "next", kind: "lesson", lessonId: nextLessonId, personIds: [] }]
    : [];
}
