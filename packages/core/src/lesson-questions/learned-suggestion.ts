import "server-only";
import { QUESTION_KINDS } from "@zoonk/ai/tasks/tutor/answer-kind";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { getSession } from "../users/get-session";
import { type LearnedSuggestionKind } from "./contract";

const RECENT_TYPED = 10;
const LEARNER_KIND_TIMES = 3;
const LEARNER_KIND_LESSONS = 2;
const SCREEN_KIND_PEOPLE = 10;
const SCREEN_KIND_SHARE = 0.2;

type LearnedKind = LearnedSuggestionKind;

function isLearnedKind(kind: string | null): kind is LearnedKind {
  return kind !== null && kind !== "other" && QUESTION_KINDS.some((known) => known === kind);
}

/** A kind the learner typed in 3 of their last 10 questions, asked in at least 2 lessons. */
export function pickLearnerKind(
  recent: readonly { kind: string | null; lessonId: string | null }[],
): LearnedKind | null {
  const lessons = new Map<LearnedKind, Set<string>>();
  const times = new Map<LearnedKind, number>();

  recent.slice(0, RECENT_TYPED).forEach(({ kind, lessonId }) => {
    if (!isLearnedKind(kind)) {
      return;
    }

    times.set(kind, (times.get(kind) ?? 0) + 1);

    if (lessonId) {
      lessons.set(kind, new Set([...(lessons.get(kind) ?? []), lessonId]));
    }
  });

  const [best] = [...times.entries()]
    .filter(
      ([kind, count]) =>
        count >= LEARNER_KIND_TIMES && (lessons.get(kind)?.size ?? 0) >= LEARNER_KIND_LESSONS,
    )
    .toSorted((a, b) => b[1] - a[1]);

  return best?.[0] ?? null;
}

/** On a kind of screen, what at least 10 people asked and a fifth of its typed questions ask. */
export function pickScreenKind({
  counts,
  people,
}: {
  counts: readonly { kind: string; questions: number }[];
  people: number;
}): LearnedKind | null {
  const total = counts.reduce((sum, { questions }) => sum + questions, 0);

  if (people < SCREEN_KIND_PEOPLE || total === 0) {
    return null;
  }

  const [best] = counts
    .filter(({ kind, questions }) => isLearnedKind(kind) && questions / total >= SCREEN_KIND_SHARE)
    .toSorted((a, b) => b.questions - a.questions);

  return best && isLearnedKind(best.kind) ? best.kind : null;
}

async function findLearnerKind(userId: string): Promise<LearnedKind | null> {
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

async function findScreenKind(screenKind: string): Promise<LearnedKind | null> {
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

/** The screen's first bold term, which fills the suggestion's object. */
function findTerm(content: unknown): string | null {
  if (!isJsonObject(content) || typeof content.text !== "string") {
    return null;
  }

  const terms = [...content.text.matchAll(BOLD)].map((match) => match.groups?.term?.trim() ?? "");
  return terms.find((term) => term.length >= MIN_TERM_LENGTH) ?? null;
}

export type LearnedSuggestion = { kind: LearnedKind; language: string; term: string | null };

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
