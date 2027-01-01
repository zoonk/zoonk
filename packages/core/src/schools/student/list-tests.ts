import { type DayItem } from "./day-contract";
import { byDue } from "./find-top";
import { type MyWork } from "./list-my-work";

type Given = MyWork["work"][number];

/**
 * Tests that aren't the thing to do now: one that's coming, one they may take again, and one they weren't here for
 * that only their teacher can give them.
 */
export function listTests({
  mine,
  show,
}: {
  mine: MyWork;
  show: (given: readonly Given[]) => DayItem[];
}): DayItem[] {
  const isAway = new Set(mine.awayOn.filter((day) => day < mine.today));

  const isMissed = ({ dueOn, givenOn, isOpen, opensOn }: Given) =>
    !isOpen &&
    givenOn !== null &&
    isAway.has(givenOn) &&
    // They had the other days of one that was open over several.
    (opensOn === null || (dueOn !== null && isAway.has(dueOn)));

  const all = mine.work.filter(({ kind }) => kind === "test");
  const tests = all.filter(({ isDone }) => !isDone);

  const coming = tests.filter(
    (test) => !test.isOpen && !isMissed(test) && (test.dueAt ?? "") > mine.now,
  );

  return [
    ...show(all.filter(({ isDone, isOpen }) => isDone && isOpen)),
    ...show(tests.filter((test) => isMissed(test))).map((test) => ({ ...test, isMissed: true })),
    ...show(coming.toSorted(byDue)),
  ];
}
