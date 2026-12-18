import { QUESTION_KINDS } from "@zoonk/ai/tasks/tutor/answer-kind";
import { type LearnedSuggestionKind } from "../contract";

export const RECENT_TYPED = 10;
const LEARNER_KIND_TIMES = 3;
const LEARNER_KIND_LESSONS = 2;
const SCREEN_KIND_PEOPLE = 10;
const SCREEN_KIND_SHARE = 0.2;

function isLearnedKind(kind: string | null): kind is LearnedSuggestionKind {
  return kind !== null && kind !== "other" && QUESTION_KINDS.some((known) => known === kind);
}

export function pickLearnerKind(
  recent: readonly { kind: string | null; lessonId: string | null }[],
): LearnedSuggestionKind | null {
  const lessons = new Map<LearnedSuggestionKind, Set<string>>();
  const times = new Map<LearnedSuggestionKind, number>();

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

export function pickScreenKind({
  counts,
  people,
}: {
  counts: readonly { kind: string; questions: number }[];
  people: number;
}): LearnedSuggestionKind | null {
  const total = counts.reduce((sum, { questions }) => sum + questions, 0);

  if (people < SCREEN_KIND_PEOPLE || total === 0) {
    return null;
  }

  const [best] = counts
    .filter(({ kind, questions }) => isLearnedKind(kind) && questions / total >= SCREEN_KIND_SHARE)
    .toSorted((a, b) => b.questions - a.questions);

  return best && isLearnedKind(best.kind) ? best.kind : null;
}
