import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import { type SkillTest, type TransactionClient, db, eq, tables } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getString } from "@zoonk/utils/json";
import { countWords } from "@zoonk/utils/string";
import { connectedTalkSeconds } from "../language/conversations/_utils/live-call-money";
import { unchanged } from "../learner/_utils/write-learner-change";
import { type Saved, changeSitting } from "./change-sitting";
import { readHeard, wasHeard } from "./heard-calls";
import { ownUser } from "./levels";
import { pauseClock } from "./pause-clock";
import { answerRow, isBeingGraded } from "./sitting-state";
import { type SkillTestText, WRITING_WORDS, passRules } from "./skill-test-contract";

const READY = { status: "ready" } as const;
const INVALID = { status: "invalidItem" } as const;

/** Every save replaces the last, until one hands the text in. Nothing is graded before the end. */
export async function submitSkillTestText(
  id: string,
  { isDone, text }: SkillTestText,
): Promise<Saved> {
  return changeSitting(id, async (tx, state) => {
    if (state.stage === "question") {
      return unchanged(INVALID);
    }

    // A save landing late never replaces what's being graded, and only the same words were saved.
    if (state.stage !== "writing" || isBeingGraded(state.writing?.answer)) {
      return unchanged(getString(state.writing?.answer, "text") === text ? READY : INVALID);
    }

    const { dueAt, level, pausedAt } = state.sitting;

    if (
      isDone &&
      (pausedAt || dueAt.getTime() > Date.now()) &&
      (!isCefrLevel(level) || countWords(text) < WRITING_WORDS[level])
    ) {
      return unchanged(INVALID);
    }

    const answer = { isDone, kind: "writing", text };

    await (state.writing
      ? tx.update(tables.attempts).set({ answer }).where(eq(tables.attempts.id, state.writing.id))
      : tx
          .insert(tables.attempts)
          .values({ ...answerRow(state.sitting), answer, durationMs: 0, isCorrect: false }));

    return READY;
  });
}

const LAST_WORDS_TRIES = 20;
const LAST_WORDS_WAIT_MS = 500;

/** Our line says what became of every call well before this, so one it says nothing of is our failure. */
const REACHED_BY_MS = 10_000;

type Test = { conversationId: string; userId: string };

function findCalls(tx: TransactionClient, { conversationId, userId }: Test) {
  return tx.query.liveCallConnections.findMany({
    orderBy: { createdAt: "asc" },
    where: { conversationId, startedAt: { isNotNull: true }, userId },
  });
}

/** The call's last words reach our server a moment after it ends. */
async function waitForLastWords(test: Test, tries = LAST_WORDS_TRIES): Promise<void> {
  const [calls, sitting] = await Promise.all([
    findCalls(db, test),
    db.query.skillTests.findFirst({ columns: { heard: true }, where: test }),
  ]);

  if (tries > 0 && calls.some(({ id }) => sitting?.heard[id]?.state !== "closed")) {
    await delay(LAST_WORDS_WAIT_MS);
    await waitForLastWords(test, tries - 1);
  }
}

/** What our server heard of a test's calls, as the answer it hands in. */
export function toTalk(sitting: SkillTest) {
  const { spokenSeconds, turns } = readHeard(sitting.heard);
  const spoke = turns.some((turn) => turn.speaker === "learner");

  const row = {
    ...answerRow(sitting),
    answer: { kind: "speaking", spokenSeconds, turns },
    durationMs: spokenSeconds * MS_PER_SECOND,
    isCorrect: false,
    score: spoke ? null : 0,
  };

  return { row, spoke };
}

/** Hands in the call from what our server heard of it: what the app says was said is never read. */
export async function submitSkillTestTalk(id: string): Promise<Saved> {
  const userId = await ownUser();

  if (!userId) {
    return { status: "unauthorized" };
  }

  const found = await db.query.skillTests.findFirst({
    columns: { conversationId: true },
    where: { id, userId },
  });

  if (!found?.conversationId) {
    return { status: found ? "invalidItem" : "notFound" };
  }

  const test = { conversationId: found.conversationId, userId };
  const since = new Date();
  await waitForLastWords(test);

  const handed = await changeSitting<Saved | { status: "lost" }>(id, async (tx, state) => {
    const { sitting, stage } = state;

    if (stage === "finish" || stage === "finished" || isBeingGraded(state.writing?.answer)) {
      return unchanged(READY);
    }

    if (stage !== "speaking") {
      return unchanged(INVALID);
    }

    const calls = await findCalls(tx, test);
    const now = new Date();
    const heard = calls.filter((call) => wasHeard(sitting.heard, call));
    const last = calls.at(-1);

    const isLost =
      last?.startedAt &&
      !wasHeard(sitting.heard, last) &&
      now.getTime() - last.startedAt.getTime() >= REACHED_BY_MS;

    const talk = toTalk(sitting);

    if (isLost) {
      return unchanged({ status: "lost" as const });
    }

    // Silence with time left is a microphone to fix, not an answer.
    if (!talk.spoke && connectedTalkSeconds(heard, now) < passRules.callSeconds) {
      return unchanged(INVALID);
    }

    await tx.insert(tables.attempts).values(talk.row);

    return READY;
  });

  if (handed.status !== "lost") {
    return handed;
  }

  // They talked and our server never heard it, so they call again with all their time.
  await pauseClock({ ...test, since });
  return READY;
}
