import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import {
  CHECK_LENGTH,
  FEWEST_TEAMS,
  RACE_LENGTH,
  getTeamStep,
  pickNextInRace,
} from "@zoonk/core/schools/room/room-answers";
import { type SaveRoom } from "@zoonk/core/schools/room/save-room";

export type RoomSet = NonNullable<RoomToAsk["set"]>;
export type RoomQuestion = RoomSet["questions"][number];
export type RoomStudent = RoomToAsk["students"][number];

type Answer = SaveRoom["asked"][number]["answers"][number];

export type AskedQuestion = {
  /** By enrollment. */
  answers: Record<string, Answer>;
  /** Hands the teacher counted: for each choice, or in a race for each table that got it. */
  hands: (number | null)[];
  /** The school has it. */
  isSaved: boolean;
  isShown: boolean;
  questionId: string;
};

/** One time a teacher asks a class, as their phone holds it. The phone is right until the school has it. */
export type RoomRun = {
  asked: AskedQuestion[];
  id: string;
  isOver: boolean;
  isRace: boolean;
  length: number;
  /** The last thing done, to go on after a call or a locked screen, and not a day later. */
  movedAt: number;
  sealed: string;
  teams: string[][];
  way: "cards" | "hands";
};

export type RoomMove =
  | { at: string; choice: number; enrollmentId: string; kind: "answer"; via: "card" | "tap" }
  | { count: number | null; kind: "hands"; place: number }
  | { kind: "end" }
  | { kind: "next" }
  | { kind: "saved"; questionIds: readonly string[] }
  | { kind: "show" };

function toAsked(questionId: string): AskedQuestion {
  return { answers: {}, hands: [], isSaved: false, isShown: false, questionId };
}

export function getCurrent(run: RoomRun): AskedQuestion | null {
  return run.asked.at(-1) ?? null;
}

export function findQuestion(set: RoomSet, questionId: string | undefined): RoomQuestion | null {
  return set.questions.find(({ id }) => id === questionId) ?? null;
}

function countOptions({ options }: Pick<RoomQuestion, "options">): number {
  return options?.length ?? 2;
}

/** How many chose each. */
export function countBars({
  asked: { answers, hands },
  question,
}: {
  asked: AskedQuestion;
  question: RoomQuestion;
}): number[] {
  const all = Object.values(answers);

  return Array.from(
    { length: countOptions(question) },
    (_, place) => (hands[place] ?? 0) + all.filter(({ choice }) => choice === place).length,
  );
}

function sum(numbers: readonly (number | null)[]): number {
  return numbers.reduce<number>((total, one) => total + (one ?? 0), 0);
}

export function countAnswered({ answers, hands }: AskedQuestion): number {
  return Object.keys(answers).length + sum(hands);
}

/** What part of the room got it. Null when nobody answered. */
function getShare({
  asked,
  question,
  run,
}: {
  asked: AskedQuestion;
  question: RoomQuestion;
  run: RoomRun;
}) {
  if (run.isRace && run.way === "hands") {
    const of = sum(run.teams.map((team) => team.length));
    return of > 0 ? sum(asked.hands) / of : null;
  }

  const bars = countBars({ asked, question });
  const all = sum(bars);
  return all > 0 ? (bars[question.right] ?? 0) / all : null;
}

/** How far each table is, from 0 to 1: a whole table that gets every question reaches the end. */
export function getTeamPlaces({ run, set }: { run: RoomRun; set: RoomSet }): number[] {
  return run.teams.map((team, index) => {
    const steps = run.asked
      .filter(({ isShown }) => isShown)
      .map(({ answers, hands, questionId }) => {
        if (run.way === "hands") {
          return team.length > 0 ? Math.min((hands[index] ?? 0) / team.length, 1) : 0;
        }

        const right = findQuestion(set, questionId)?.right;

        return getTeamStep(
          team.flatMap((id) => {
            const answer = answers[id];
            return answer ? [{ isRight: answer.choice === right }] : [];
          }),
        );
      });

    return sum(steps) / run.length;
  });
}

function pickNext(run: RoomRun, set: RoomSet): RoomQuestion | null {
  const ids = run.asked.map(({ questionId }) => questionId);

  if (!run.isRace) {
    return set.questions.find(({ id }) => !ids.includes(id)) ?? null;
  }

  const last = getCurrent(run);
  const question = findQuestion(set, last?.questionId);

  return pickNextInRace({
    asked: ids,
    questions: set.questions,
    share: last && question ? getShare({ asked: last, question, run }) : null,
  });
}

export function hasNext(run: RoomRun, set: RoomSet): boolean {
  return run.asked.length < run.length && pickNext(run, set) !== null;
}

/** A test asks every one of its questions. */
function getLength({ isRace, set }: { isRace: boolean; set: RoomSet }): number {
  const { length } = set.questions;
  return set.testId ? length : Math.min(isRace ? RACE_LENGTH : CHECK_LENGTH, length);
}

export function startRun({
  isRace,
  now,
  set,
  teams,
  way,
}: {
  isRace: boolean;
  now: number;
  set: RoomSet;
  teams: string[][];
  way: RoomRun["way"];
}): RoomRun {
  const run: RoomRun = {
    asked: [],
    id: crypto.randomUUID(),
    isOver: false,
    isRace,
    length: getLength({ isRace, set }),
    movedAt: now,
    sealed: set.sealed,
    teams: isRace ? teams : [],
    way,
  };

  const first = pickNext(run, set);
  return first ? { ...run, asked: [toAsked(first.id)] } : { ...run, isOver: true };
}

function changeCurrent(run: RoomRun, change: (asked: AskedQuestion) => AskedQuestion): RoomRun {
  return {
    ...run,
    asked: run.asked.map((one, index) => (index === run.asked.length - 1 ? change(one) : one)),
  };
}

function putAnswer(
  asked: AskedQuestion,
  move: Extract<RoomMove, { kind: "answer" }>,
): AskedQuestion {
  const { at, choice, enrollmentId, via } = move;
  const before = asked.answers[enrollmentId];

  // What the teacher tapped is what the student said, whatever a card nearby shows, and a tap on what a card
  // already said makes it the teacher's too.
  const isSettled = via === "card" && (before?.via === "tap" || before?.choice === choice);

  if (asked.isShown || isSettled) {
    return asked;
  }

  const answer = { at, choice, enrollmentId, id: crypto.randomUUID(), via };
  return { ...asked, answers: { ...asked.answers, [enrollmentId]: answer } };
}

function putHands(asked: AskedQuestion, { count, place }: { count: number | null; place: number }) {
  const hands = Array.from({ length: Math.max(asked.hands.length, place + 1) }, (_, index) =>
    index === place ? count : (asked.hands[index] ?? null),
  );

  return { ...asked, hands };
}

export function moveRun({
  move,
  now,
  run,
  set,
}: {
  move: RoomMove;
  now: number;
  run: RoomRun;
  set: RoomSet;
}): RoomRun {
  const moved = { ...run, movedAt: now };

  switch (move.kind) {
    case "answer":
      return changeCurrent(moved, (asked) => putAnswer(asked, move));
    case "hands":
      return changeCurrent(moved, (asked) => putHands(asked, move));
    case "show": {
      const shown = changeCurrent(moved, (asked) => ({ ...asked, isShown: true }));
      // In a test nobody sees an answer: what the room said is saved, and the next question is up.
      return set.testId ? moveRun({ move: { kind: "next" }, now, run: shown, set }) : shown;
    }
    case "next": {
      const next = hasNext(run, set) ? pickNext(run, set) : null;

      return next
        ? { ...moved, asked: [...run.asked, toAsked(next.id)] }
        : { ...moved, isOver: true };
    }
    case "end":
      return { ...moved, isOver: true };
    case "saved":
      return {
        ...run,
        asked: run.asked.map((one) =>
          move.questionIds.includes(one.questionId) ? { ...one, isSaved: true } : one,
        ),
      };
    default:
      return move satisfies never;
  }
}

/** What the school doesn't have yet. A question still open can change, so it waits. */
export function listToSave(run: RoomRun): SaveRoom["asked"] {
  return run.asked
    .filter(({ isSaved, isShown }) => isShown && !isSaved)
    .map(({ answers, hands, questionId }) => ({
      answers: Object.values(answers),
      hands: run.way === "hands" && !run.isRace ? hands.map((count) => count ?? 0) : null,
      questionId,
    }));
}

/** Tables in the class's own order, as even as they go, for a teacher who hasn't picked any. */
export function splitTeams({
  count,
  enrollmentIds,
}: {
  count: number;
  enrollmentIds: readonly string[];
}): string[][] {
  const most = Math.max(FEWEST_TEAMS, count);

  return Array.from({ length: most }, (_, team) =>
    enrollmentIds.filter((__, index) => Math.floor((index * most) / enrollmentIds.length) === team),
  );
}
