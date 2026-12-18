import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { getSession } from "../users/get-session";
import { RECENT_TYPED, pickLearnerKind, pickScreenKind } from "./_utils/learned-kind";
import { type LearnedSuggestionKind } from "./contract";

async function findLearnerKind(userId: string): Promise<LearnedSuggestionKind | null> {
  const recent = await prisma.lessonQuestion.findMany({
    orderBy: { createdAt: "desc" },
    select: { kind: true, libraryStep: { select: { lessonId: true } } },
    take: RECENT_TYPED,
    where: { kind: { not: null }, suggestion: null, thread: { userId } },
  });

  return pickLearnerKind(
    recent.map(({ kind, libraryStep }) => ({ kind, lessonId: libraryStep?.lessonId ?? null })),
  );
}

async function findScreenKind(screenKind: string): Promise<LearnedSuggestionKind | null> {
  const [counts, people] = await Promise.all([
    prisma.$queryRaw<{ kind: string; questions: number }[]>`
      SELECT q.kind::text AS kind, COUNT(*)::int AS questions
      FROM lesson_questions q
      JOIN library_steps s ON s.id = q.library_step_id
      WHERE q.kind IS NOT NULL AND q.suggestion IS NULL AND s.kind::text = ${screenKind}
      GROUP BY q.kind`,
    prisma.$queryRaw<{ people: number }[]>`
      SELECT COUNT(DISTINCT t.user_id)::int AS people
      FROM lesson_questions q
      JOIN library_steps s ON s.id = q.library_step_id
      JOIN lesson_question_threads t ON t.id = q.thread_id
      WHERE q.kind IS NOT NULL AND q.suggestion IS NULL AND s.kind::text = ${screenKind}`,
  ]);

  return pickScreenKind({ counts, people: people[0]?.people ?? 0 });
}

const BOLD = /\*\*(?<term>[^*\n]{1,60})\*\*/gu;

/** A bold point label (**A**) names a mark, not the idea the screen teaches. */
const MIN_TERM_LENGTH = 3;

function findTerm(content: unknown): string | null {
  if (!isJsonObject(content) || typeof content.text !== "string") {
    return null;
  }

  const terms = [...content.text.matchAll(BOLD)].map((match) => match.groups?.term?.trim() ?? "");
  return terms.find((term) => term.length >= MIN_TERM_LENGTH) ?? null;
}

export type LearnedSuggestion = {
  kind: LearnedSuggestionKind;
  language: string;
  term: string | null;
};

/**
 * What the fourth suggestion on a lesson screen asks: the learner's own kind of question while
 * their memory is on, else the kind people ask most on this kind of screen; null for the default.
 */
export async function getLearnedSuggestion({
  stepId,
}: {
  stepId: string;
}): Promise<LearnedSuggestion | null> {
  const session = await getSession();

  if (!session || !isUuid(stepId)) {
    return null;
  }

  const userId = session.user.id;

  const [step, profile] = await Promise.all([
    prisma.step.findFirst({
      select: { content: true, kind: true, lesson: { select: { language: true } } },
      where: { id: stepId, lesson: libraryRowsVisibleTo(userId) },
    }),
    prisma.userLearningProfile.findUnique({ select: { memoryEnabled: true }, where: { userId } }),
  ]);

  if (!step) {
    return null;
  }

  const mine = (profile?.memoryEnabled ?? true) ? await findLearnerKind(userId) : null;
  const kind = mine ?? (await findScreenKind(step.kind));

  return kind ? { kind, language: step.lesson.language, term: findTerm(step.content) } : null;
}
