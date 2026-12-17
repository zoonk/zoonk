import { type listWrittenTasks } from "../../../library/exams/written-tasks";

type Basis = Pick<ReturnType<typeof listWrittenTasks>[number], "grading" | "lines" | "points">;
type ZeroRule = { kinds?: readonly string[] | null; maxLines?: number | null };

const LINE_COUNTED_ZEROS = new Set(["copiedSupport", "tooFewLines"]);

/**
 * The answers a sheet zeroes, whichever way its notice was read into rules: one rule naming two
 * triggers zeroes what two rules naming one each do. A line limit belongs only to triggers counted
 * in lines.
 */
function groupZeroTriggers(zeroing: readonly ZeroRule[]) {
  const triggers = zeroing.flatMap(({ kinds, maxLines }) =>
    (kinds ?? []).map((kind) => ({
      kind,
      maxLines: LINE_COUNTED_ZEROS.has(kind) ? (maxLines ?? null) : null,
    })),
  );

  return [...Map.groupBy(triggers, ({ maxLines }) => maxLines)]
    .map(([maxLines, own]) => ({
      kinds: [...new Set(own.map(({ kind }) => kind))].toSorted(),
      maxLines,
    }))
    .toSorted((first, second) => (first.maxLines ?? 0) - (second.maxLines ?? 0));
}

function readsAsNumbers(rounding: Basis["grading"]["rounding"]) {
  return rounding && { mode: rounding.mode, stage: rounding.stage, step: rounding.step };
}

/**
 * A mean's weights for the criteria no award scale already states, as [id, points, weight], so
 * two criteria swapping weights change it: absent while every one weighs 1, as an unweighted
 * mean does.
 */
function meanWeights({ combination, criteria }: Basis["grading"]) {
  const weights =
    combination?.method === "mean"
      ? criteria.flatMap(({ awards, id, points, weight }) =>
          awards ? [] : [{ id, points, weight: weight ?? 1 }],
        )
      : [];

  return weights.some(({ weight }) => weight !== 1)
    ? weights
        .toSorted((first, second) => first.id.localeCompare(second.id))
        .map(({ id, points, weight }) => [id, points, weight])
    : null;
}

/**
 * The facts that change a mark. Fields a sheet states only when it has them are left out when
 * absent, so a sheet without them keeps the basis it was issued with.
 */
function getWritingGradingFacts(grading: Basis["grading"]) {
  const { combination, criteria, language, limits, rounding, totalSuppressed, zeroing } = grading;

  const scales = criteria.flatMap(({ awards, id, weight }) =>
    awards ? [{ awards, id, weight }] : [],
  );

  const weights = meanWeights(grading);

  return {
    criteria: criteria.map(({ points }) => points).toSorted((a, b) => (a ?? -1) - (b ?? -1)),
    language: language && {
      factor: language.factor,
      formula: language.formula?.replaceAll(/\s+/gu, ""),
      method: language.method,
    },
    rounding: readsAsNumbers(rounding),
    zeroing: groupZeroTriggers(zeroing),
    ...(combination && { combination: { method: combination.method, step: combination.step } }),
    ...(limits?.length && { limits: limits.map(({ criteria: ids, max }) => ({ ids, max })) }),
    ...(scales.length > 0 && {
      scales: scales.map(({ awards, id, weight }) => ({
        awards: awards.map(({ count, points, pointsHigh }) => [points, pointsHigh, count]),
        id,
        weight,
      })),
    }),
    ...(totalSuppressed && { totalSuppressed }),
    ...(weights && { weights }),
  };
}

function getWritingTaskBasis({ grading, lines, points }: Basis): string {
  return JSON.stringify([lines, points, getWritingGradingFacts(grading)]);
}

export function matchesWritingTaskBasis({ prompt, task }: { prompt: Basis; task: Basis }): boolean {
  return getWritingTaskBasis(prompt) === getWritingTaskBasis(task);
}

/**
 * Whether a saved answer still answers this task: an answer to it, marked by the rules the task
 * has now. A correction that changes how the task is marked leaves earlier answers out of its
 * estimate and out of a mock's verdict alike.
 */
export function answersWritingTask({
  prompt,
  task,
}: {
  prompt: Basis & { taskKey: string };
  task: Basis & { key: string };
}): boolean {
  return prompt.taskKey === task.key && matchesWritingTaskBasis({ prompt, task });
}
