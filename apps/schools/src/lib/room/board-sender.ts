import { type ShowOnBoard } from "@zoonk/core/schools/room/board";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import {
  type RoomRun,
  type RoomSet,
  countAnswered,
  countBars,
  findQuestion,
  getCurrent,
  getTeamPlaces,
} from "./room-run";

/** A count goes up card by card, and once a second is as often as a board asks. */
const REST_MS = 1000;
const TRY_AGAIN_MS = 2000;
/**
 * One the line lost never holds back the next: the board drops an older one that arrives late. A question
 * takes five seconds on the slowest line a school has, so this waits for more than that.
 */
const GIVE_UP_MS = 12_000;

/** A screen of a lesson. */
type ScreenWish = { at: number; lessonId: string; version: number };

/** A step of the class's plan. */
type StepWish = { at: number; planId: string; sessionId: string };

/** What the board should say, whatever it says now. */
export type BoardWish = QuestionWish | ScreenWish | StepWish;

export type QuestionWish = {
  answer: Extract<ShowOnBoard["shown"], { kind: "answer" }>["answer"] | null;
  answered: number;
  at: number;
  isOver: boolean;
  length: number;
  of: number;
  questionId: string;
  race: { teams: number[] } | null;
  sealed: string;
};

export function toBoardWish({
  of,
  run,
  set,
}: {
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
  if (wish.isOver && !wish.race) {
    return says ? { kind: "nothing" } : null;
  }

  if (wish.isOver && wish.race) {
    return says?.isOver ? null : { kind: "finish", race: wish.race };
  }

  if (says?.questionId !== wish.questionId) {
    const { at, length, questionId, race, sealed } = wish;
    return { at, kind: "question", length, questionId, race, sealed };
  }

  if (wish.answer && !says.answer) {
    return { answer: wish.answer, kind: "answer", race: wish.race };
  }

  return says.answered === wish.answered ? null : { kind: "count" };
}

/** What the board says before this phone has said anything: maybe the last lesson's. */
const UNKNOWN = "unknown";

type Says = BoardWish | typeof UNKNOWN | null;

/** The one step that takes the board from what it says to what it should. Null when it's there. */
export function getNextStep(said: Says, wish: BoardWish | null): ShowOnBoard["shown"] | null {
  if (!wish) {
    return said ? { kind: "nothing" } : null;
  }

  const says = said === UNKNOWN ? null : said;

  if ("lessonId" in wish) {
    return says && "lessonId" in says && says.at === wish.at ? null : { ...wish, kind: "screen" };
  }

  if ("sessionId" in wish) {
    return says && "sessionId" in says && says.at === wish.at ? null : { ...wish, kind: "step" };
  }

  return getQuestionStep(says && "questionId" in says ? says : null, wish);
}

function toSaid(shown: ShowOnBoard["shown"], wish: BoardWish | null): BoardWish | null {
  if (shown.kind === "nothing" || !wish) {
    return null;
  }

  return shown.kind === "question" && "questionId" in wish
    ? { ...wish, answer: null, isOver: false }
    : wish;
}

function giveUp(): Promise<null> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(null), GIVE_UP_MS);
  });
}

/**
 * Keeps a class's board saying what the teacher's phone says: one request at a time, and always the latest, so
 * a slow line skips counts and never a question.
 */
export function makeBoardSender(classSubjectId: string): {
  stop: () => void;
  wish: (next: BoardWish | null) => void;
} {
  let says: Says = UNKNOWN;
  let wanted: BoardWish | null = null;
  let isSending = false;
  let isStopped = false;
  let turn = 0;

  const send = async () => {
    const shown = getNextStep(says, wanted);

    if (!shown || isSending) {
      return;
    }

    isSending = true;
    const sent = wanted;
    turn = Math.max(turn + 1, Date.now());

    const sending = postToApp<{ status: string }>({
      body: {
        change: "showOnBoard",
        input: {
          answered: sent && "answered" in sent ? sent.answered : 0,
          classSubjectId,
          of: sent && "of" in sent ? sent.of : 0,
          shown,
          turn,
        } satisfies ShowOnBoard,
      },
      path: "/api/room",
    });

    const answer = await Promise.race([sending, giveUp()]);

    isSending = false;

    if (answer?.status === "ready") {
      says = toSaid(shown, sent);
    } else if (answer?.status === "refused") {
      // The board forgot the question, so it's said again from the start.
      says = UNKNOWN;
    }

    // Left behind on a line that's gone, the board clears itself.
    if (isStopped && !answer) {
      return;
    }

    const isCount = getNextStep(says, wanted)?.kind === "count";
    const rest = isCount ? REST_MS : 0;
    setTimeout(() => void send(), answer?.status === "ready" ? rest : TRY_AGAIN_MS);
  };

  return {
    stop: () => {
      isStopped = true;
      wanted = null;
      void send();
    },
    wish: (next) => {
      wanted = next;
      void send();
    },
  };
}
