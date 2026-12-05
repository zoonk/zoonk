import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getStartOfLocalDay } from "../../learner/_utils/local-time";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { resolveViewGoal } from "../../view-models/_utils/resolve-view-goal";
import { type PronunciationReviewsView } from "./pronunciation-contract";
import { MAX_PRONUNCIATION_ROUND_WORDS } from "./pronunciation-rules";

export type PronunciationReviewsResult =
  | { reviews: PronunciationReviewsView; status: "ready" }
  | { status: "noGoal" | "notFound" | "notLanguage" | "unauthorized" };

export function findDuePronunciationReviews({
  language,
  now,
  take,
  userId,
}: {
  language: string;
  now: Date;
  take?: number;
  userId: string;
}) {
  return prisma.pronunciationReview.findMany({
    include: { word: { include: { pronunciations: true } } },
    orderBy: [{ dueAt: "asc" }, { id: "asc" }],
    take,
    where: { dueAt: { lte: now }, language, userId },
  });
}

/** The learner's next local day with words due after now, and how many fall on it. */
async function findNextPronunciationDay({
  language,
  now,
  timeZone,
  userId,
}: {
  language: string;
  now: Date;
  timeZone: string;
  userId: string;
}): Promise<PronunciationReviewsView["nextDay"]> {
  const next = await prisma.pronunciationReview.findFirst({
    orderBy: [{ dueAt: "asc" }, { id: "asc" }],
    select: { dueAt: true },
    where: { dueAt: { gt: now }, language, userId },
  });

  if (!next?.dueAt) {
    return null;
  }

  const localDate = getDateInTimeZone({ date: next.dueAt, timeZone });

  const end = getStartOfLocalDay({
    localDate: new Date(localDate.getTime() + MS_PER_DAY),
    timeZone,
  });

  const count = await prisma.pronunciationReview.count({
    where: { dueAt: { gt: now, lt: end }, language, userId },
  });

  return { count, day: localDate.toISOString().slice(0, 10) };
}

export async function getPronunciationReviews(
  input: { goalId?: string } = {},
): Promise<PronunciationReviewsResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(input.goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;
  const { userId } = goal;

  if (goal.kind !== "language" || !goal.targetLanguage) {
    return { status: "notLanguage" };
  }

  const now = new Date();

  const rows = await findDuePronunciationReviews({
    language: goal.targetLanguage,
    now,
    take: MAX_PRONUNCIATION_ROUND_WORDS,
    userId,
  });

  const nextDay =
    rows.length > 0
      ? null
      : await findNextPronunciationDay({
          language: goal.targetLanguage,
          now,
          timeZone: getAnswerTimeZone({ goal }),
          userId,
        });

  return {
    reviews: {
      goalId: goal.id,
      language: goal.targetLanguage,
      nextDay,
      words: rows.map((row) => {
        const guide = row.word.pronunciations.find(
          (pronunciation) => pronunciation.userLanguage === row.userLanguage,
        );

        return {
          audioUrl: row.word.audioUrl,
          id: row.id,
          respelling: guide?.pronunciation ?? null,
          romanization: row.word.romanization,
          tip: guide?.tip ?? null,
          word: row.word.word,
        };
      }),
    },
    status: "ready",
  };
}
