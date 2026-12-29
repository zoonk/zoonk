import "server-only";
import { type SkillTest, type TransactionClient, db, foundRow, tables } from "@zoonk/db";
import { isCefrLevel } from "@zoonk/utils/cefr";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { getString } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getCertificatesCacheTag } from "../cache/tags";
import {
  findOwnedConversation,
  readConversation,
} from "../language/conversations/get-language-conversation";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { ITEM_IMAGE_INCLUDE } from "../library/items/item-image";
import { ITEM_SET_INCLUDE, toItemSetView } from "../library/items/item-sets";
import { type StudyAnswerInput } from "../sessions/contract";
import { type Saved, changeSitting } from "./change-sitting";
import { ownUser, targetOf } from "./levels";
import { timeLeftMs } from "./resume-clock";
import { type Ungraded, claimGrading, gradeAndSettle, settle } from "./settle-sitting";
import { isHandedIn } from "./sitting-close";
import { getResult } from "./sitting-result";
import { type State, answerRow, isBeingGraded, loadState } from "./sitting-state";
import { WRITING_WORDS } from "./skill-test-contract";
import { toTalk } from "./submissions";
import { writingTask } from "./talk";
import { fitsQuestion, gradeTestItem, readTestItem } from "./test-item";

type Input = Omit<StudyAnswerInput, "timeZone">;

async function loadQuestion(tx: TransactionClient, state: State) {
  if (!state.next || state.stage !== "question") {
    return null;
  }

  const row = await tx.query.items.findFirst({
    where: { heldFor: "test", id: state.next.id, skillId: state.next.skillId },
    with: { ...ITEM_IMAGE_INCLUDE.with, ...ITEM_SET_INCLUDE.with },
  });

  const question = row && readTestItem({ row, sittingId: state.sitting.id });

  if (!question) {
    throw new Error("Missing test question");
  }

  return { ...question, set: toItemSetView({ item: row, reveal: false }) };
}

async function readTitle(sitting: SkillTest) {
  if (!sitting.courseId) {
    return null;
  }

  const course = await db.query.courses.findFirst({
    columns: { title: true },
    where: { id: sitting.courseId },
  });

  return course?.title ?? null;
}

async function readTalk({ conversationId, userId }: SkillTest) {
  const owned = await findOwnedConversation({
    conversationId: foundRow(conversationId),
    inTest: true,
    userId,
  });

  return readConversation({ owned, userId });
}

async function readWriting({ sitting, writing }: State) {
  const { level } = sitting;

  if (!isCefrLevel(level)) {
    throw new Error("Missing test language");
  }

  return {
    prompt: await writingTask(sitting),
    text: getString(writing?.answer, "text") ?? "",
    words: WRITING_WORDS[level],
  };
}

export async function getSkillTest(id: string) {
  const userId = await ownUser();

  if (!userId) {
    return { status: "unauthorized" as const };
  }

  const state = await loadState(db, { id, userId });

  if (!state) {
    return { status: "notFound" as const };
  }

  const { stage, sitting, answered } = state;

  // What's next stays unseen until they go on, or a stopped clock would be time to think.
  const isPaused = sitting.pausedAt !== null && stage !== "finish" && stage !== "finished";

  const [question, title, result, conversation, writing] = await Promise.all([
    isPaused ? null : loadQuestion(db, state),
    readTitle(sitting),
    getResult(state),
    stage === "speaking" && !isPaused ? readTalk(sitting) : null,
    stage === "writing" && !isPaused ? readWriting(state) : null,
  ]);

  return {
    sitting: {
      answered,
      conversation,
      dueAt: isPaused ? null : sitting.dueAt.toISOString(),
      id,
      next: question && { ...question.view, set: question.set },
      now: new Date().toISOString(),
      profileSkillId: sitting.profileSkillId,
      result,
      secondsLeft: isPaused ? Math.round(timeLeftMs(sitting) / MS_PER_SECOND) : null,
      stage: isPaused ? ("paused" as const) : stage,
      target: targetOf(sitting),
      title,
      total: sitting.asked,
      writing,
    },
    status: "ready" as const,
  };
}

export async function answerSkillTest(id: string, input: Input): Promise<Saved> {
  return changeSitting(id, async (tx, state) => {
    if (state.byItem.has(input.itemId) || state.stage === "finish" || state.stage === "finished") {
      return unchanged({ status: "ready" });
    }

    if (state.next?.id !== input.itemId) {
      return unchanged({ status: "invalidItem" });
    }

    const question = await loadQuestion(tx, state);
    const { answer, durationMs, itemId } = input;

    if (!question || !fitsQuestion(question, answer)) {
      return unchanged({ status: "invalidItem" });
    }

    const isCorrect = gradeTestItem(question, answer);

    await tx
      .insert(tables.attempts)
      .values({ ...answerRow(state.sitting), answer, durationMs, isCorrect, itemId });

    return { status: "ready" };
  });
}

/** Goes on after something of ours failed, with the time that was left. */
export async function resumeSkillTest(id: string): Promise<Saved> {
  return changeSitting(id, async () => ({ status: "ready" }));
}

/** A call our server heard counts even when the app closed before handing it in. */
async function withHeardTalk(tx: TransactionClient, state: State): Promise<State> {
  const { sitting, speaking, writing } = state;
  const isWaiting = !speaking && isHandedIn(writing?.answer) && !isBeingGraded(writing?.answer);
  const talk = isWaiting ? toTalk(sitting) : null;

  return talk?.spoke
    ? {
        ...state,
        speaking: foundRow(await tx.insert(tables.attempts).values(talk.row).returning()),
      }
    : state;
}

/**
 * Grades what was written and said, then settles the sitting. While another device's request is
 * grading it, the sitting still reads as `finish`.
 */
export async function finishSkillTest(id: string): Promise<Saved> {
  const userId = await ownUser();

  if (!userId) {
    return { status: "unauthorized" };
  }

  const claim = await writeLearnerChange<
    Saved | { rows: Ungraded[]; sitting: SkillTest; status: "grade" }
  >({ userId }, async (tx) => {
    const state = await loadState(tx, { id, isFinishing: true, userId });

    if (!state) {
      return unchanged({ status: "notFound" });
    }

    if (state.stage === "finished") {
      return unchanged({ status: "ready" });
    }

    if (state.stage !== "finish") {
      return unchanged({ status: "invalidItem" });
    }

    const rows = await claimGrading(tx, await withHeardTalk(tx, state));

    if (!rows) {
      return unchanged({ status: "ready" });
    }

    if (rows.length > 0) {
      return { rows, sitting: state.sitting, status: "grade" };
    }

    await settle(tx, state);
    return { status: "ready" };
  });

  if (claim.status === "grade") {
    await gradeAndSettle(claim);
  }

  if (claim.status === "grade" || claim.status === "ready") {
    revalidateCacheTags([getAllowanceCacheTag(userId), getCertificatesCacheTag(userId)]);
    return { status: "ready" };
  }

  return claim;
}
