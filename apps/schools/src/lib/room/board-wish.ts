import { type ShowOnBoard } from "@zoonk/core/schools/room/board";
import {
  type RoomRun,
  type RoomSet,
  countAnswered,
  countBars,
  findQuestion,
  getCurrent,
  getTeamPlaces,
} from "./room-run";

/** A screen of a lesson. */
type ScreenWish = {
  at: number;
  /** How much of what happens on it was shown. */
  beat: number;
  lessonId: string;
  /** How many times the teacher had it said again. */
  said?: number;
  version: number;
};

/** A step of the class's plan. */
type StepWish = { at: number; planId: string; sessionId: string };

/** What the board should say, whatever it says now. */
export type BoardWish = QuestionWish | ScreenWish | StepWish;

export type QuestionWish = {
  answer: Extract<ShowOnBoard["shown"], { kind: "answer" }>["answer"] | null;
  answered: number;
  at: number;
  isOver: boolean;
  /** Everything answered is on our side, so the class's goal counts it. */
  isSaved: boolean;
  /** Each student's own result, which the wall says nothing of. */
  isTest: boolean;
  length: number;
  of: number;
  questionId: string;
  race: { teams: number[] } | null;
  sealed: string;
};

export function toBoardWish({
  isSaved,
  of,
  run,
  set,
}: {
  isSaved: boolean;
  of: number;
  run: RoomRun;
  set: RoomSet;
}): QuestionWish | null {
  const asked = getCurrent(run);
  const question = findQuestion(set, asked?.questionId);

  if (!asked || !question) {
    return null;
  }

  return {
    answer: asked.isShown
      ? { bars: run.isRace ? null : countBars({ asked, question }), right: question.right }
      : null,
    answered: countAnswered(asked),
    at: run.asked.length - 1,
    isOver: run.isOver,
    isSaved,
    isTest: set.testId !== undefined,
    length: run.length,
    of,
    questionId: question.id,
    race: run.isRace ? { teams: getTeamPlaces({ run, set }) } : null,
    sealed: run.sealed,
  };
}

function getQuestionStep(
  says: QuestionWish | null,
  wish: QuestionWish,
): ShowOnBoard["shown"] | null {
  const { isOver, isSaved, race: raced } = wish;

  if (isOver && wish.isTest && !raced) {
    return says ? { kind: "nothing" } : null;
  }

  if (isOver) {
    return says?.isOver && says.isSaved === isSaved
      ? null
      : { isSaved, kind: "finish", race: raced };
  }

  if (says?.questionId !== wish.questionId) {
    const { at, length, questionId, race, sealed } = wish;
    return { at, kind: "question", length, questionId, race, sealed };
  }

  // Tables whose hands are counted move after the answer is up.
  const hasMoved = raced?.teams.some((place, team) => place !== says.race?.teams[team]);

  if (wish.answer && (!says.answer || hasMoved)) {
    return { answer: wish.answer, kind: "answer", race: wish.race };
  }

  return says.answered === wish.answered ? null : { kind: "count" };
}

/** Sent whole again when it's said again, since a board speaks each time something new arrives. */
function getScreenStep(
  says: ScreenWish | null,
  { said = 0, ...screen }: ScreenWish,
): ShowOnBoard["shown"] | null {
  const isThere = says?.at === screen.at && says.beat === screen.beat && (says.said ?? 0) === said;

  return isThere ? null : { ...screen, kind: "screen" };
}

/** What the board says before this phone has said anything: maybe the last lesson's. */
export const UNKNOWN = "unknown";

export type Says = BoardWish | typeof UNKNOWN | null;

/** The one step that takes the board from what it says to what it should. Null when it's there. */
export function getNextStep(said: Says, wish: BoardWish | null): ShowOnBoard["shown"] | null {
  if (!wish) {
    return said ? { kind: "nothing" } : null;
  }

  const says = said === UNKNOWN ? null : said;

  if ("lessonId" in wish) {
    return getScreenStep(says && "lessonId" in says ? says : null, wish);
  }

  if ("sessionId" in wish) {
    return says && "sessionId" in says && says.at === wish.at ? null : { ...wish, kind: "step" };
  }

  return getQuestionStep(says && "questionId" in says ? says : null, wish);
}
