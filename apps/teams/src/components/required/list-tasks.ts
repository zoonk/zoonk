import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { isInTheWay } from "./find-obstacle";
import { type Duty, listOwn } from "./list-own";
import { type listWaiting } from "./list-waiting";
import { type PartRow, type RequirementFacts } from "./part-words";

export type LawChange = NonNullable<LawCard["changes"]>[number];

/** One thing only the company itself can do for a training. */
export type Task =
  | { ask: LawCard["asks"][number]; kind: "untaught" }
  | { change: LawChange; kind: "change" }
  | { duty: Duty; kind: "duty" }
  | { kind: "class" }
  | { kind: "loose"; loose: RequirementFacts["loose"][number] }
  | { kind: "part"; row: PartRow }
  | { kind: "photos" | "print"; people: ReturnType<typeof listWaiting> }
  | { kind: "said"; rows: PartRow[] };

type Asked = {
  card: LawCard | null;
  /** Recording a class is one of them, and not the page's button. */
  recordsHere: boolean;
  required: RequirementFacts;
  rows: readonly PartRow[];
  runs: boolean;
  /** Whose certificate waits to be signed on paper. */
  waiting: ReturnType<typeof listWaiting>;
};

/** A change of its law that isn't about one of the company's own lines. */
function findChange(card: LawCard, changesOn: string | null): LawChange | undefined {
  const isOfDuty = card.asks.some((ask) => ask.by === "company" && ask.since === changesOn);
  return isOfDuty ? undefined : card.changes?.find(({ since }) => since === changesOn);
}

/** For whoever runs training. A team's lead has only the papers and the class. */
function listOfCompany({ card, required, rows }: Asked): { done: Task[]; open: Task[] } {
  const { changesOn, duties, isOwnCourse, loose, untaughtIds } = required;
  const own = card ? listOwn(card, duties) : [];
  const said = rows.filter(({ isMissing }) => !isMissing);
  const change = card && findChange(card, changesOn);
  const untaught = new Set(isOwnCourse ? untaughtIds : []);

  const toDuties = (isDone: boolean): Task[] =>
    own.filter(({ done }) => (done !== null) === isDone).map((duty) => ({ duty, kind: "duty" }));

  return {
    done: [...toDuties(true), ...(said.length > 0 ? [{ kind: "said" as const, rows: said }] : [])],
    open: [
      ...rows
        .filter((row) => row.isMissing && !isInTheWay(row))
        .map((row): Task => ({ kind: "part", row })),
      ...(card?.asks ?? [])
        .filter(({ id }) => untaught.has(id))
        .map((ask): Task => ({ ask, kind: "untaught" })),
      ...(change ? [{ change, kind: "change" as const }] : []),
      ...loose.map((one): Task => ({ kind: "loose", loose: one })),
      ...toDuties(false),
    ],
  };
}

/** What's left, in the order to do it, and what's done. */
export function listTasks(asked: Asked): { done: Task[]; open: Task[] } {
  const { recordsHere, required, runs, waiting } = asked;
  const { done, open } = runs ? listOfCompany(asked) : { done: [], open: [] };

  return {
    done,
    open: [
      ...(waiting.length > 0
        ? [
            { kind: "print" as const, people: waiting },
            { kind: "photos" as const, people: waiting },
          ]
        : []),
      ...(required.takesClass && recordsHere ? [{ kind: "class" as const }] : []),
      ...open,
    ],
  };
}
