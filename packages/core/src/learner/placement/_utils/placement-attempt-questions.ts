import { courseSearch } from "../course-search";
import { getTestMinutes } from "../test-minutes";
import { type PlacementAttempt } from "./placement-attempt-record";
import { type loadEvidence, toPlacementEvidence } from "./placement-evidence";

export function readAttemptQuestions({
  attempt,
  attempts,
}: {
  attempt: PlacementAttempt;
  attempts: Awaited<ReturnType<typeof loadEvidence>>["attempts"];
}) {
  const given = attempts.filter(
    (answer) => answer.focusTestId === attempt.id && answer.itemId !== null,
  );

  const evidence = given.flatMap((row) => toPlacementEvidence(row) ?? []);
  const search = attempt.search;

  const answers = given.flatMap((answer) =>
    answer.itemId ? [{ correct: answer.isCorrect, itemId: answer.itemId }] : [],
  );

  const choice = search?.topics
    ? courseSearch({
        answers,
        ceiling: search.questions,
        position: search.position,
        topics: search.topics,
      })
    : null;

  const itemId = choice?.itemId ?? null;
  const topic = search?.topics?.find((t) => itemId && t.itemIds.includes(itemId));
  const startedPastSkillIds = [...(choice?.startedPast ?? [])];
  const waiting = search?.topics === null;
  const complete = !itemId && !waiting;
  const questions = search?.questions ?? Math.max(1, given.length);

  const settled = search ? "found" : "material_exhausted";
  const finished = given.length >= questions ? "question_cap" : settled;
  const end = complete ? finished : "stopped";

  return {
    answered: given.length,
    chapter: topic?.chapter ?? null,
    complete,
    durationMs: given.reduce((sum, a) => sum + a.durationMs, 0),
    end,
    estimatedMinutes: getTestMinutes(questions),
    itemId,
    partAnswers: given.map((answer) => answer.skillId),
    questions,
    startedPastSkillIds,
    unknowns: evidence.filter((answer) => answer.outcome === "dontKnow").length,
    waiting,
  } as const;
}
