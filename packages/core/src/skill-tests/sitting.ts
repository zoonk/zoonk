import { type SkillTest, type TransactionClient, db, eq, tables } from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { type z } from "zod";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getCertificatesCacheTag } from "../cache/tags";
import {
  gradeChoiceAnswer,
  parseChoiceItem,
  showChoiceItem,
  toQuestionView,
} from "../learner/_utils/choice-items";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { type itemAnswerInputSchema } from "../learner/contract";
import { ITEM_IMAGE_INCLUDE } from "../library/items/item-image";
import { ITEM_SET_INCLUDE, toItemSetView } from "../library/items/item-sets";
import { courseTopics, ownUser, progress, targetOf } from "./levels";
import { recordPass } from "./record-pass";
import { type SkillTestResult, passRules } from "./skill-test-contract";
import { writingTask } from "./talk";

type Input = z.infer<typeof itemAnswerInputSchema>;
type Status = "ready" | "notFound" | "invalidItem" | "unauthorized";
type Saved = { status: Status };
const CLAIM_MS = 90_000;
export function grading(row: { score: number | null; answeredAt: Date } | undefined) {
  return row?.score === null && row.answeredAt.getTime() + CLAIM_MS > Date.now();
}

export async function loadState(tx: TransactionClient, userId: string, id: string) {
  const sitting = await tx.query.skillTests.findFirst({ where: { id, userId } });

  if (!sitting) {
    return null;
  }

  const answers = await tx.query.attempts.findMany({
    columns: {
      answer: true,
      answeredAt: true,
      id: true,
      isCorrect: true,
      itemId: true,
      score: true,
    },
    where: { focusTestId: id, userId },
  });

  const byItem = new Map(answers.map((answer) => [answer.itemId, answer]));
  const next = sitting.questions.find((question) => !byItem.has(question.id));
  const writing = answers.find((row) => isJsonObject(row.answer) && row.answer.kind === "writing");

  const speaking = answers.find(
    (row) => isJsonObject(row.answer) && row.answer.kind === "speaking",
  );

  const answered = answers.filter((row) => row.itemId !== null).length;

  const stage = stageOf({
    next: Boolean(next),
    sitting,
    speaking: Boolean(speaking && speaking.score !== null),
    writing: Boolean(writing && writing.score !== null),
  });

  return { answered, byItem, next, sitting, speaking, stage, writing };
}
type State = NonNullable<Awaited<ReturnType<typeof loadState>>>;

function stageOf({
  sitting,
  next,
  writing,
  speaking,
}: {
  sitting: SkillTest;
  next: boolean;
  writing: boolean;
  speaking: boolean;
}) {
  if (sitting.finishedAt) {
    return "finished";
  }

  if (sitting.dueAt.getTime() <= Date.now()) {
    return "finish";
  }

  if (next) {
    return "question";
  }

  if (sitting.kind === "languageLevel") {
    if (!writing) {
      return "writing";
    }

    if (!speaking) {
      return "speaking";
    }
  }

  return "finish";
}

async function loadQuestion(tx: TransactionClient, state: State) {
  if (!state.next || state.stage !== "question") {
    return null;
  }

  const row = await tx.query.items.findFirst({
    where: { heldFor: "test", id: state.next.id, skillId: state.next.skillId },
    with: { ...ITEM_IMAGE_INCLUDE.with, ...ITEM_SET_INCLUDE.with },
  });

  const item = row ? parseChoiceItem(row) : null;

  if (!row || !item) {
    throw new Error("Missing test question");
  }

  const shown = showChoiceItem({ item, seed: state.sitting.id + row.id });

  return {
    item,
    shown,
    view: { ...toQuestionView(shown), set: toItemSetView({ item: row, reveal: false }) },
  };
}

function score({ sitting, byItem, writing, speaking }: State) {
  const right = sitting.questions.filter(({ id }) => byItem.get(id)?.isCorrect);
  const skills: SkillTestResult["skills"] = [];

  if (sitting.kind === "course") {
    return { passed: right.length >= passRules.course, right: right.length, skills };
  }

  const reading = right.filter((row) => row.skillId === sitting.questions[0]?.skillId).length;

  if (reading < passRules.reading) {
    skills.push("reading");
  }

  if (right.length - reading < passRules.listening) {
    skills.push("listening");
  }

  if (!writing?.isCorrect) {
    skills.push("writing");
  }

  if (!speaking?.isCorrect) {
    skills.push("speaking");
  }

  return { passed: skills.length === 0, right: right.length, skills };
}

async function getResult(state: State): Promise<SkillTestResult | null> {
  const { sitting, byItem } = state;
  const { userId, kind, key, finishedAt, language } = sitting;

  if (!finishedAt) {
    return null;
  }

  if (sitting.passed) {
    return {
      passed: true,
      retryAt: null,
      skills: [],
      testedAt: finishedAt.toISOString(),
      topics: [],
    };
  }

  const target = targetOf(sitting);

  const history = await db.query.skillTests.findMany({
    columns: { finishedAt: true, id: true, key: true, kind: true, passed: true },
    orderBy: { startedAt: "desc" },
    where: { finishedAt: { lte: finishedAt }, key, kind, userId },
  });

  const missed = new Set(
    sitting.questions
      .filter((question) => !byItem.get(question.id)?.isCorrect)
      .map((question) => question.skillId),
  );

  const topics = target.kind === "course" ? await courseTopics(db, target, language) : [];

  return {
    passed: false,
    retryAt: progress(history, target).retryAt,
    skills: score(state).skills,
    testedAt: null,
    topics: topics.filter((topic) => missed.has(topic.skillId)),
  };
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

export async function getSkillTest(id: string) {
  const userId = await ownUser();

  if (!userId) {
    return { status: "unauthorized" as const };
  }

  const state = await loadState(db, userId, id);

  if (!state) {
    return { status: "notFound" as const };
  }

  const { stage, sitting, answered } = state;

  const [question, title, result] = await Promise.all([
    loadQuestion(db, state),
    readTitle(sitting),
    getResult(state),
  ]);

  return {
    sitting: {
      answered,
      conversationId: stage === "speaking" ? sitting.conversationId : null,
      dueAt: sitting.dueAt.toISOString(),
      id,
      next: question?.view ?? null,
      now: new Date().toISOString(),
      profileSkillId: sitting.profileSkillId,
      result,
      stage,
      target: targetOf(sitting),
      title,
      total: sitting.asked,
      writingPrompt: stage === "writing" ? await writingTask(sitting) : null,
    },
    status: "ready" as const,
  };
}

export function answerRow(sitting: SkillTest) {
  const now = new Date();

  return {
    answeredAt: now,
    focusTestId: sitting.id,
    fromLesson: false,
    hour: now.getUTCHours(),
    isPlacement: true,
    localDate: now,
    userId: sitting.userId,
  };
}

function writeSitting(
  userId: string,
  id: string,
  save: (
    tx: TransactionClient,
    state: State,
  ) => Promise<Saved | ReturnType<typeof unchanged<Saved>>>,
) {
  return writeLearnerChange<Saved>({ userId }, async (tx) => {
    const state = await loadState(tx, userId, id);
    return state ? save(tx, state) : unchanged({ status: "notFound" });
  });
}

export async function answerSkillTest(id: string, input: Input): Promise<Saved> {
  const userId = await ownUser();

  if (!userId) {
    return { status: "unauthorized" };
  }

  return writeSitting(userId, id, async (tx, state) => {
    if (state.byItem.has(input.itemId) || state.stage === "finish" || state.stage === "finished") {
      return unchanged({ status: "ready" });
    }

    if (state.next?.id !== input.itemId) {
      return unchanged({ status: "invalidItem" });
    }

    const question = await loadQuestion(tx, state);
    const { answer, durationMs, itemId } = input;

    if (
      !question ||
      !(
        "dontKnow" in answer ||
        ("selectedIndex" in answer && answer.selectedIndex < (question.view.options?.length ?? 0))
      )
    ) {
      return unchanged({ status: "invalidItem" });
    }

    const { isCorrect } = gradeChoiceAnswer({ ...question, answer });

    await tx
      .insert(tables.attempts)
      .values({ ...answerRow(state.sitting), answer, durationMs, isCorrect, itemId });

    return { status: "ready" };
  });
}

export async function finishSkillTest(id: string): Promise<Saved> {
  const userId = await ownUser();

  if (!userId) {
    return { status: "unauthorized" };
  }

  const saved = await writeSitting(userId, id, async (tx, state) => {
    if (state.stage === "finished") {
      return unchanged({ status: "ready" });
    }

    if (state.stage !== "finish" || grading(state.writing) || grading(state.speaking)) {
      return unchanged({ status: "invalidItem" });
    }

    const pending = state.speaking ?? state.writing;

    if (pending?.score === null) {
      await tx.delete(tables.attempts).where(eq(tables.attempts.id, pending.id));
    }

    const { passed, right } = score(state);
    const finishedAt = new Date();

    await tx
      .update(tables.skillTests)
      .set({ finishedAt, passed, right })
      .where(eq(tables.skillTests.id, id));

    if (passed) {
      await recordPass(tx, state.sitting, finishedAt);
    }

    return { status: "ready" };
  });

  if (saved.status === "ready") {
    revalidateCacheTags([getCertificatesCacheTag(userId)]);
  }

  return saved;
}
