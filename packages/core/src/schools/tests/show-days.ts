import { z } from "zod";
import { type SchoolFacts } from "../access/school-facts";
import { toSchoolDay } from "../work/given-rows";
import { type ReadTest } from "./hold-test";
import { findLatestClosing } from "./test-days";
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
  /** Whether whoever is asking may see how it went by now. */
  mayRead: boolean;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
  test: ReadTest;
}) {
  const { dueAt, opensAt, resultsAt } = row;
  const isOnScreens = isGiven && rules.way === "screens";
  const latest = findLatestClosing({ rules, timeZone });
  const mayGoOn = latest === null || latest > now;

  return {
    day: opensAt && toSchoolDay(opensAt, timeZone),
    isOpen: isOnScreens && !(dueAt && dueAt <= now),
    keepsResults: !mayRead,
    lastDay: rules.isOverDays && dueAt ? toSchoolDay(dueAt, timeZone) : null,
    mayGiveTime: isOnScreens && mayGoOn && !resultsAt,
    mayKeepOpen:
      isOnScreens && mayGoOn && !resultsAt && dueAt !== null && (!latest || latest > dueAt),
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
