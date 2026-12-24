import "server-only";
import {
  type Mistake,
  type TransactionClient,
  db,
  desc,
  eq,
  foundRow,
  jsonAt,
  sql,
  tables,
} from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { type MistakeReplay, loadMistakeReplays } from "../../mistakes/mistake-replay";
import { type MistakeSnapshot } from "../../mistakes/mistake-snapshot";
import {
  MAX_RULE_QUESTIONS,
  type MistakePatternContent,
  type MistakeRule,
  type RuleQuestion,
  mistakePatternContentSchema,
} from "./pattern-contract";

type StoredRule = MistakeRule & {
  isTypos: boolean;
  /** Every mistake it was found in, those fixed since included. */
  sourceIds: string[];
  /** What one run asks; an older rule can hold more. */
  unasked: RuleQuestion[];
};

/** A question on a rule, played, graded and counted as a mistake that was never missed. */
export type RuleMistake = Mistake & {
  replay: MistakeReplay & { tutorAvailable: boolean };
  ruleId: string;
};

/**
 * Newest first; a mistake two rules explain is under the newest. A company's goals have none: their
 * practice asks only what the company teaches, and a rule and its questions are written by Zoonk.
 */
export async function loadMistakeRules({
  mistakeIds,
  owner: { organizationId, userId },
}: {
  mistakeIds: readonly string[];
  /** The goal the mistakes are of, or the learner. */
  owner: { organizationId?: string | null; userId: string };
}): Promise<StoredRule[]> {
  if (mistakeIds.length === 0 || organizationId) {
    return [];
  }

  const rows = await db.query.mistakePatterns.findMany({
    columns: { content: true, id: true, kind: true, mistakeIds: true, title: true },
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: { mistakeIds: { arrayOverlaps: [...mistakeIds] }, userId },
  });

  const left = new Set(mistakeIds);

  return rows.flatMap((row) => {
    const content = mistakePatternContentSchema.safeParse(row.content).data;
    const shared = content ? row.mistakeIds.filter((id) => left.delete(id)) : [];

    return content && shared.length > 0
      ? [
          {
            contrast: content.contrast,
            id: row.id,
            isTypos: row.kind === "typos",
            mistakeIds: shared,
            rule: content.rule,
            sourceIds: row.mistakeIds,
            title: row.title,
            unasked: content.drill
              .filter((question) => !question.asked)
              .slice(0, MAX_RULE_QUESTIONS),
          },
        ]
      : [];
  });
}

export function toMistakeRuleView({
  contrast,
  id,
  mistakeIds,
  rule,
  title,
}: StoredRule): MistakeRule {
  return { contrast, id, mistakeIds, rule, title };
}

/** The rule to teach before each mistake and each question on it; only typos leaves nothing to teach. */
export function getRulesByMistake(rules: readonly StoredRule[]): ReadonlyMap<string, StoredRule> {
  return new Map(
    rules
      .filter((rule) => !rule.isTypos)
      .flatMap((rule) =>
        [...rule.mistakeIds, ...rule.unasked.map(({ id }) => id)].map((id) => [id, rule] as const),
      ),
  );
}

/** The rule a run opens with, whose questions weren't asked yet. */
export function findNextRule(rules: readonly StoredRule[]): StoredRule | null {
  return rules.find((rule) => rule.unasked.length > 0) ?? null;
}

type LessonReplay = Extract<MistakeReplay, { kind: "lesson" }>;

function toRuleStep(
  question: RuleQuestion,
  skillId: string | null,
): LessonReplay["lesson"]["step"] {
  return {
    citation: null,
    content: {
      basis: null,
      ...(question.translation && { context: question.translation }),
      options: question.options.map((text, index) => ({
        id: `option-${index}`,
        isCorrect: text.trim() === question.answer.trim(),
        reason: question.feedback,
        text,
      })),
      question: question.sentence,
    },
    id: question.id,
    image: null,
    imagePending: false,
    kind: "check",
    marks: null,
    position: 0,
    skillId,
  };
}

/** Asked with the level and languages of a lesson one of the rule's mistakes comes from. */
async function toRuleMistakes({
  questions,
  ruleId,
  sourceIds,
  userId,
}: {
  questions: readonly RuleQuestion[];
  ruleId: string;
  sourceIds: readonly string[];
  userId: string;
}): Promise<RuleMistake[]> {
  // oxlint-disable-next-line zoonk/visible-mistakes -- Only their lesson is read, never shown.
  const sources = await db.query.mistakes.findMany({
    orderBy: { id: "asc" },
    where: { id: { in: [...sourceIds] }, userId },
  });

  const replays = await loadMistakeReplays({ mistakes: sources, userId });

  const source = sources
    .map((mistake) => ({ mistake, replay: replays.get(mistake.id) }))
    .find(({ replay }) => replay?.kind === "lesson");

  if (source?.replay?.kind !== "lesson") {
    return [];
  }

  const { mistake, replay } = source;

  return questions.map((question): RuleMistake => {
    const step = toRuleStep(question, mistake.skillId);

    const snapshot: MistakeSnapshot = {
      answer: null,
      ...(question.translation && { context: question.translation }),
      correctAnswer: question.answer,
      explanation: question.feedback,
      format: step.kind,
      question: question.sentence,
    };

    return {
      attemptId: null,
      cause: "gap",
      createdAt: mistake.createdAt,
      fixedAt: null,
      id: question.id,
      itemId: null,
      missedAt: mistake.createdAt,
      replay: { kind: "lesson", lesson: { ...replay.lesson, step }, tutorAvailable: false },
      ruleId,
      skillId: mistake.skillId,
      snapshot,
      status: "open",
      stepId: null,
      updatedAt: mistake.updatedAt,
      userId,
    };
  });
}

export function loadRuleMistakes({
  rule,
  userId,
}: {
  rule: StoredRule;
  userId: string;
}): Promise<RuleMistake[]> {
  return toRuleMistakes({
    questions: rule.unasked,
    ruleId: rule.id,
    sourceIds: rule.sourceIds,
    userId,
  });
}

function findQuestionRow(
  client: TransactionClient,
  { questionId, userId }: { questionId: string; userId: string },
) {
  return client.query.mistakePatterns
    .findFirst({
      columns: { content: true, id: true, mistakeIds: true },
      where: {
        RAW: (row) => jsonAt(row.content, ["drill"]).contains([{ id: questionId }]),
        userId,
      },
    })
    .then((row) => row ?? null);
}

/** By its own id, asked or not, so an answer sent again reads its first result. */
export async function findRuleMistake({
  learner: { organizationId, userId },
  questionId,
}: {
  learner: LearnerScope;
  questionId: string;
}): Promise<RuleMistake | null> {
  const row = organizationId ? null : await findQuestionRow(db, { questionId, userId });
  const content = mistakePatternContentSchema.safeParse(row?.content).data;

  if (!row || !content) {
    return null;
  }

  const [mistake] = await toRuleMistakes({
    questions: content.drill.filter((question) => question.id === questionId),
    ruleId: row.id,
    sourceIds: row.mistakeIds,
    userId,
  });

  return mistake ?? null;
}

/** Caller holds the learner lock, so of two answers to a question only the first is asked. */
export async function askRuleQuestion(
  tx: TransactionClient,
  { questionId, userId }: { questionId: string; userId: string },
): Promise<boolean> {
  const row = await findQuestionRow(tx, { questionId, userId });
  const content = mistakePatternContentSchema.safeParse(row?.content).data;

  if (!row || !content?.drill.some((question) => question.id === questionId && !question.asked)) {
    return false;
  }

  const asked: MistakePatternContent = {
    ...content,
    drill: content.drill.map((question) =>
      question.id === questionId ? { ...question, asked: true } : question,
    ),
  };

  foundRow(
    await tx
      .update(tables.mistakePatterns)
      .set({ content: asked })
      .where(eq(tables.mistakePatterns.id, row.id))
      .returning({ id: tables.mistakePatterns.id }),
  );

  return true;
}

/** A missed question is a mistake from then on, under the rule it asked about. */
export async function keepMissedRuleQuestion(
  tx: TransactionClient,
  { attemptId, ruleId, userId }: { attemptId: string; ruleId: string; userId: string },
): Promise<void> {
  // oxlint-disable-next-line zoonk/visible-mistakes -- The mistake this answer just made.
  const missed = await tx.query.mistakes.findFirst({
    columns: { id: true },
    where: { attemptId, userId },
  });

  if (missed) {
    foundRow(
      await tx
        .update(tables.mistakePatterns)
        .set({ mistakeIds: sql`array_append(${tables.mistakePatterns.mistakeIds}, ${missed.id})` })
        .where(eq(tables.mistakePatterns.id, ruleId))
        .returning({ id: tables.mistakePatterns.id }),
    );
  }
}
