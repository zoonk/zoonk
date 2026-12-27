import { z } from "zod";
import { type SchoolFacts } from "../access/school-facts";
import { toSchoolDay } from "../work/given-rows";
import { type ReadTest } from "./hold-test";
import { keepsResults } from "./keeps-results";
import { type TestRules, isKeptByOffice } from "./test-rules";

export const roundDaysSchema = z.object({
  firstDay: z.iso.date(),
  /** It's still this school's own or its town's, so a wrong key is theirs to put right. */
  isKept: z.boolean(),
  lastDay: z.iso.date(),
  /** The questions this class already told them about. */
  toldIds: z.array(z.string()),
});

/** When it opens and closes, as its page says it. */
export function toDays({
  mayRead,
  now,
  school: { timeZone },
  test: { isGiven, row, rules },
}: {
  /** Whoever is asking teaches this class, or every class has sat it. */
  mayRead: boolean;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
  test: ReadTest;
}) {
  const { dueAt, opensAt } = row;

  return {
    day: opensAt && toSchoolDay(opensAt, timeZone),
    isOpen: isGiven && rules.way === "screens" && !(dueAt && dueAt <= now),
    keepsResults: !mayRead || keepsResults(row, now),
    lastDay: rules.isOverDays && dueAt ? toSchoolDay(dueAt, timeZone) : null,
  };
}

export function showRound({ rules, school }: { rules: TestRules; school: SchoolFacts }) {
  const { round, window } = rules;

  return (
    round &&
    window && {
      ...window,
      isKept: isKeptByOffice({ rules, school }),
      toldIds: round.saysWrong.map(({ questionId }) => questionId),
    }
  );
}
