import { type ShowOnBoard } from "@zoonk/core/schools/room/board";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { type BoardWish, type Says, UNKNOWN, getNextStep } from "./board-wish";

/** A count goes up card by card, and once a second is as often as a board asks. */
const REST_MS = 1000;
const TRY_AGAIN_MS = 2000;
/**
 * One the line lost never holds back the next: the board drops an older one that arrives late. A question
 * takes five seconds on the slowest line a school has, so this waits for more than that.
 */
const GIVE_UP_MS = 12_000;

function toSaid(shown: ShowOnBoard["shown"], wish: BoardWish | null): BoardWish | null {
  if (shown.kind === "nothing" || !wish) {
    return null;
  }

  if (shown.kind === "screen" && "lessonId" in wish) {
    return { ...wish, answer: null };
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
