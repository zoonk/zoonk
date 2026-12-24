import "server-only";
import { randomUUID } from "node:crypto";
import { type Filter, type TransactionClient, and, countRows, jsonAt, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../../cache/tags";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { mistakesOf, visibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { readMistakeSnapshot } from "../../mistakes/mistake-snapshot";
import { findLearnerLanguageGoal } from "../_utils/language-goal";
import { MAX_RULE_QUESTIONS, type MistakePatternContent } from "./pattern-contract";

const MAX_MISTAKES = 20;
const MISTAKES_PER_CHECK = 3;
const RECENT_DAYS = 14;

type LearnerLanguage = { language: string; organizationId?: string | null; userId: string };

async function newMistakesWhere({
  db = prisma,
  language,
  organizationId,
  userId,
}: LearnerLanguage & { db?: TransactionClient }): Promise<Filter<"Mistake">> {
  const latest = await db.orm.public.MistakePattern.where({ language, userId })
    .orderBy((row) => row.createdAt.desc())
    .select("createdAt")
    .first();

  const since = new Date(
    Math.max(Date.now() - RECENT_DAYS * MS_PER_DAY, latest?.createdAt.getTime() ?? 0),
  );

  return (mistake, tools) =>
    and(
      mistake.createdAt.gt(since),
      mistakesOf({ organizationId, userId })(mistake, tools),
      mistake.step.some((step) => step.lesson.some({ targetLanguage: language })),
    );
}

/** Every third new mistake owes a look for a pattern, decided by the answer that makes it. */
export async function isPatternCheckDue(
  input: LearnerLanguage & { db: TransactionClient },
): Promise<boolean> {
  const count = await countRows(
    input.db.orm.public.Mistake.where(visibleMistakeWhere).where(await newMistakesWhere(input)),
  );

  return count >= MISTAKES_PER_CHECK && count % MISTAKES_PER_CHECK === 0;
}

async function loadNewMistakes(input: LearnerLanguage) {
  const where = await newMistakesWhere(input);

  const [count, mistakes] = await Promise.all([
    countRows(prisma.orm.public.Mistake.where(visibleMistakeWhere).where(where)),
    prisma.orm.public.Mistake.where(visibleMistakeWhere)
      .where(where)
      .orderBy((mistake) => mistake.createdAt.desc())
      .limit(MAX_MISTAKES)
      .select("id", "snapshot")
      .all(),
  ]);

  return { count, mistakes };
}

/**
 * Internal, for the follow-up the third new mistake owes. It reads the mistakes as of when it runs,
 * so asks that arrive before it run are one check. A model failure throws.
 */
export async function checkMistakePattern({ language, userId }: LearnerLanguage): Promise<void> {
  const goal = await findLearnerLanguageGoal({ targetLanguage: language, userId });

  const { count, mistakes } = await loadNewMistakes({
    language,
    organizationId: goal?.organizationId,
    userId,
  });

  if (count < MISTAKES_PER_CHECK) {
    return;
  }

  const snapshots = mistakes.map((mistake) => readMistakeSnapshot(mistake.snapshot));

  const { findMistakePattern } = await import("@zoonk/ai/tasks/language/mistake-pattern");

  const { data, provenance } = await findMistakePattern({
    analytics: { contentScope: "personal", distinctId: userId, goalId: goal?.id },
    learnerLanguage: goal?.language ?? "en",
    mistakes: snapshots.map((snapshot) => ({
      answer: snapshot.answer ?? "",
      correctAnswer: snapshot.correctAnswer ?? "",
      format: snapshot.format ?? "",
      question: snapshot.question,
    })),
    targetLanguage: language,
  });

  if (data.kind === "none") {
    return;
  }

  const mistakeIds = data.mistakeNumbers.flatMap((number) => mistakes[number - 1]?.id ?? []);

  const content: MistakePatternContent = {
    contrast: data.contrast,
    drill: data.drill
      .slice(0, MAX_RULE_QUESTIONS)
      .map((question) => ({ ...question, asked: false, id: randomUUID() })),
    rule: data.rule,
  };

  const pattern = {
    content,
    kind: data.kind,
    language,
    mistakeIds,
    title: data.title,
    userId,
    ...toProvenanceData(provenance),
  };

  await writeLearnerChange({ userId }, async (tx) => {
    await tx.orm.public.MistakePattern.create(pattern);

    if (pattern.kind !== "typos") {
      await tx.orm.public.Attempt.where((row, tools) =>
        and(
          row.isCorrect.eq(false),
          row.mistakes.some((mistake) =>
            and(
              visibleMistakeWhere(mistake, tools),
              mistake.id.in(mistakeIds),
              jsonAt(tools, mistake.snapshot, ["format"]).eq("typedAnswer"),
              mistake.userId.eq(userId),
            ),
          ),
          row.targetLanguage.eq(language),
          row.userId.eq(userId),
        ),
      ).updateAndCount({ cause: "gap" });
    }
  });

  revalidateCacheTags([getUserProgressCacheTag(userId)]);

  await trackLearnerEvents({
    events: [
      {
        name: "Mistake Pattern Found",
        properties: { pattern_kind: data.kind, target_language: language },
      },
    ],
    goalId: goal?.id,
    userId,
  });
}
