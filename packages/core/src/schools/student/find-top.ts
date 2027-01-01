import { type MyWork } from "./list-my-work";

type Given = MyWork["work"][number];

/** Soonest first. What has no day comes after, oldest first. */
export function byDue(a: Given, b: Given): number {
  return (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9") || a.givenAt.localeCompare(b.givenAt);
}

/**
 * The one thing to do now, by rules a student could guess: a test that's open, then what the class has open, then what's late, then
 * the lesson the class is on, then whatever is due first. Nothing ever says it's late.
 */
export function findTop({ mine, open }: { mine: MyWork; open: readonly Given[] }): Given | null {
  const openNow = new Set(mine.subjects.filter(({ isOpen }) => isOpen).map(({ id }) => id));

  const classLesson = (given: Given) =>
    given.kind === "lesson" && given.isForClass && given.isGiven;

  const sorted = open.toSorted(byDue);

  return (
    sorted.find(({ kind }) => kind === "test") ??
    open.findLast((given) => classLesson(given) && openNow.has(given.classSubjectId)) ??
    sorted.find(({ dueAt }) => dueAt !== null && dueAt < mine.now) ??
    open.findLast((given) => classLesson(given)) ??
    sorted[0] ??
    null
  );
}
