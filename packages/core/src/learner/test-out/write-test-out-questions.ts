import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  LEVEL_TEST_OUT_LISTENING_FORMATS,
  toListeningItem,
} from "@zoonk/ai/tasks/listening/listening-set-schema";
import { writeListeningSet } from "@zoonk/ai/tasks/listening/write-listening-set";
import { type Skill, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getGoalsCacheTag } from "../../cache/tags";
import { levelTestOutLevelSchema } from "../../language/level-test/level-test-contract";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import { toListeningContent } from "../../library/listening/listening-content";
import { getAnswerTimeZone } from "../_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
import { listLevelTopicIds, pickLevelQuestions } from "./_utils/level-topics";
import { pickScopeQuestions } from "./_utils/scope-questions";
import { testOutStartedEvent } from "./_utils/started-event";
import { readQuestionRefs } from "./_utils/test-out-view";
import { TEST_OUT_QUESTIONS_PER_SKILL } from "./test-out-rules";

type ListeningTopic = Pick<Skill, "description" | "id" | "name">;

function loadOpenSitting(testOutId: string) {
  return db.query.testOuts
    .findFirst({ where: { finishedAt: { isNull: true }, id: testOutId }, with: { goal: true } })
    .then((row) => row ?? null);
}

/**
 * Internal, for the run writing a level test-out's recording: what it needs, read again so a
 * sitting that already has its questions, or a recording someone else voiced, writes nothing.
 */
export async function readTestOutListening(testOutId: string) {
  const sitting = await loadOpenSitting(testOutId);
  const level = levelTestOutLevelSchema.safeParse(sitting?.level).data;
  const scriptLanguage = sitting?.goal.targetLanguage;

  if (!sitting || !level || !scriptLanguage || readQuestionRefs(sitting).length > 0) {
    return null;
  }

  const { goal, userId } = sitting;

  const skillIds = await listLevelTopicIds({
    goalId: goal.id,
    level,
    timeZone: getAnswerTimeZone({ goal }),
    userId,
  });

  const [bank, sharedTopics] = await Promise.all([
    loadQuestionBank({ goal }).then((questions) =>
      pickLevelQuestions({ bank: questions, skillIds, tx: db, userId }),
    ),
    db.query.skills.findMany({
      columns: { description: true, id: true, name: true },
      where: { id: { in: [...skillIds] }, ownerId: { isNull: true }, visibility: "public" },
    }),
  ]);

  if (bank.listening) {
    return null;
  }

  const topics = new Map(sharedTopics.map((topic) => [topic.id, topic]));

  return {
    language: goal.language,
    level,
    scriptLanguage,
    topic: skillIds.flatMap((id) => topics.get(id) ?? [])[0] ?? null,
    unvoicedSetId: bank.unvoicedSetId,
  };
}

export async function writeTestOutListeningSet({
  analytics,
  language,
  level,
  scriptLanguage,
  serviceTier,
  topic,
}: {
  analytics: AiGenerationContext;
  language: string;
  level: string;
  scriptLanguage: string;
  serviceTier?: ServiceTier;
  topic: ListeningTopic;
}) {
  const plays = 2;
  const task = "A three-minute recording that puts the topic in an everyday situation.";

  const written = await writeListeningSet({
    accents: [],
    analytics,
    count: TEST_OUT_QUESTIONS_PER_SKILL,
    exam: null,
    formats: LEVEL_TEST_OUT_LISTENING_FORMATS,
    language,
    level,
    plays,
    scriptLanguage,
    serviceTier,
    skills: [topic],
    task,
  });

  const { problems, set } = written.data;

  if (problems.length > 0) {
    throw new Error(problems.join(" "));
  }

  return {
    content: toListeningContent({ plays, scriptLanguage, set, task: null }),
    items: set.questions.map((question) => ({
      format: question.format,
      item: toListeningItem(question),
      skillId: topic.id,
    })),
    kind: "audio" as const,
    language,
    minItems: TEST_OUT_QUESTIONS_PER_SKILL,
    optionLanguage: scriptLanguage,
    provenance: written.provenance,
  };
}

/**
 * Internal, for the run writing a sitting's questions, once they're written: picks them for the
 * sitting, read the way a start picks them. False while the test still lacks some, so the run
 * fails and the learner's Try again writes only what's missing.
 */
export async function fillTestOut(
  testOutId: string,
  platform: AnalyticsPlatform | null = null,
): Promise<boolean> {
  const sitting = await loadOpenSitting(testOutId);

  if (!sitting) {
    return false;
  }

  const { goal, userId } = sitting;
  const level = levelTestOutLevelSchema.safeParse(sitting.level).data;
  const scope = sitting.chapterId ? { chapterId: sitting.chapterId } : level && { level };

  if (!scope) {
    return false;
  }

  const filled = await writeLearnerChange({ userId }, async (tx) => {
    const current = await tx.query.testOuts.findFirst({ where: { id: testOutId } });

    if (!current || current.finishedAt || readQuestionRefs(current).length > 0) {
      return unchanged({
        event: null,
        ready: Boolean(current && readQuestionRefs(current).length > 0),
      });
    }

    const picked = await pickScopeQuestions({ goal, scope, tx, userId });

    if (picked.status !== "ready" || picked.questions.length === 0) {
      return unchanged({ event: null, ready: false });
    }

    foundRow(
      await tx
        .update(tables.testOuts)
        .set({ questions: picked.questions })
        .where(eq(tables.testOuts.id, testOutId))
        .returning({ id: tables.testOuts.id }),
    );

    return { event: testOutStartedEvent(goal, current, picked.questions.length), ready: true };
  });

  if (filled.event) {
    revalidateCacheTags([getGoalsCacheTag(userId)]);
    await trackLearnerEvents({ events: [filled.event], goalId: goal.id, platform, userId });
  }

  return filled.ready;
}

/** A retry keeps already written questions. Only a run that saved nothing can return its assist. */
export async function settleTestOutWriting({
  testOutId,
  usageId,
  written,
}: {
  testOutId: string;
  usageId: string;
  written: boolean;
}) {
  const sitting = await loadOpenSitting(testOutId);

  if (!sitting) {
    return;
  }

  const { userId } = sitting;

  const changed = await writeLearnerChange({ userId }, async (tx) => {
    const current = await tx.query.testOuts.findFirst({ where: { id: testOutId } });

    if (!current || current.finishedAt || readQuestionRefs(current).length > 0) {
      return unchanged(false);
    }

    const { rowCount } = await tx
      .update(tables.usageRecords)
      .set(written ? { countedAt: new Date() } : { releasedAt: new Date(), targetId: usageId })
      .where(
        matching.usageRecords({
          countedAt: { isNull: true },
          id: usageId,
          kind: "assist",
          releasedAt: { isNull: true },
          targetId: testOutId,
          userId,
        }),
      );

    const count = rowCount ?? 0;

    return count ? true : unchanged(false);
  });

  if (changed && !written) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }
}
