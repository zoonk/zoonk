import { type z } from "zod";
import { type seeNewPeopleToMe } from "../path/for-new-people";
import { type seeQuestionsToMe } from "../required/questions";
import { type Decision } from "../results/decision-contract";
import { type seeHome } from "../results/see-home";
import { findNextStop } from "./find-next-stop";
import { type TodayItem, type seeToday } from "./see-today";

type Today = z.output<typeof seeToday.output>;
type Month = NonNullable<Today["month"]>;
type Question = z.output<typeof seeQuestionsToMe.output>["questions"][number];
type NewPerson = z.output<typeof seeNewPeopleToMe.output>["rows"][number];

/** One thing that waits for somebody, whatever they are there. */
export type QueueEntry =
  | { decision: Decision; kind: "decision" }
  | { answer: Today["answers"][number]; kind: "answer" }
  | { count: number; kind: "returns" }
  | { day: Date; kind: "lastDay" }
  | { item: Month["items"][number]; kind: "monthStop"; open: TodayItem | null }
  | { item: TodayItem; kind: "given" }
  | { kind: "newPerson"; row: NewPerson }
  | { kind: "nowOwns"; wasLeavingOn: Date | null }
  | { kind: "question"; question: Question }
  | { kind: "someoneNew"; practice: Today["comingBack"][number] }
  | { ask: Today["toShow"][number]; kind: "toShow" };

type Waiting = {
  home: z.output<typeof seeHome.output>;
  mine: Today;
  newPeople: readonly NewPerson[];
  questions: readonly Question[];
};

/** Somebody is stopped until they act. */
const STOPS_SOMEBODY = [
  "join",
  "plan",
  "otherLanguage",
  "note",
  "shown",
] as const satisfies readonly Decision["kind"][];

/** A law or a change asks for it. */
const IS_ASKED = [
  "class",
  "signatures",
  "yourPart",
  "stillRight",
] as const satisfies readonly Decision["kind"][];

function listMonth(month: Today["month"]): QueueEntry[] {
  const next = month && findNextStop(month);

  return next
    ? [
        {
          item: next,
          kind: "monthStop",
          open: month.open.find(({ id }) => id === next.workId) ?? null,
        },
      ]
    : [];
}

const toGiven = (items: readonly TodayItem[]) =>
  items.map((item) => ({ item, kind: "given" as const }));

const toDecisions = (some: readonly Decision[]) =>
  some.map((decision) => ({ decision, kind: "decision" as const }));

/** By its day, then what somebody they know waits for or said, then the rest. */
function listOwn({
  answers,
  comingBack,
  leavesOn,
  month,
  open,
  returns,
  toShow,
}: Today): QueueEntry[] {
  // Somebody else says when it's done, so it's there to know and never the thing to do.
  const theirs = open.filter(({ waitsForPerson }) => waitsForPerson === null);

  return [
    ...listMonth(month),
    ...toGiven(theirs.filter(({ dueOn }) => dueOn !== null)),
    ...answers.map((answer) => ({ answer, kind: "answer" as const })),
    ...toShow.map((ask) => ({ ask, kind: "toShow" as const })),
    ...toGiven(theirs.filter(({ dueOn }) => dueOn === null)),
    ...(returns > 0 ? [{ count: returns, kind: "returns" as const }] : []),
    ...comingBack.map((practice) => ({ kind: "someoneNew" as const, practice })),
    ...(leavesOn ? [{ day: leavesOn, kind: "lastDay" as const }] : []),
    ...toGiven(open.filter(({ waitsForPerson }) => waitsForPerson !== null)),
  ];
}

/**
 * One order for everybody: a person who's stopped until they act, then their own work, then what a law or a change
 * asks, then drafts, the oldest first. So what an AI wrote never comes before a person.
 */
export function orderQueue({ home, mine, newPeople, questions }: Waiting): QueueEntry[] {
  const waiting = questions.filter(({ answer }) => answer === null);
  const asked = new Set(waiting.map(({ id }) => id));

  // A question about a course reaches them both ways, and is answered as a question.
  const decisions = home.decisions.filter((one) => !("id" in one && asked.has(one.id)));

  const pick = (kinds: readonly Decision["kind"][]) =>
    kinds.flatMap((kind) => decisions.filter((decision) => decision.kind === kind));

  const drafts = decisions
    .filter((decision) => decision.kind === "draft" || decision.kind === "proposal")
    .toSorted((a, b) => a.since.getTime() - b.since.getTime());

  return [
    ...toDecisions(pick(STOPS_SOMEBODY)),
    ...waiting.map((question) => ({ kind: "question" as const, question })),
    ...newPeople.map((row) => ({ kind: "newPerson" as const, row })),
    ...listOwn(mine),
    ...(mine.nowOwns ? [{ kind: "nowOwns" as const, ...mine.nowOwns }] : []),
    ...toDecisions(pick(IS_ASKED)),
    ...toDecisions(drafts),
  ];
}
