import { TASK_WAITS } from "@zoonk/ai/task-waits";
import { productionTier, summarizeRunLatency } from "../eval-tier";
import { meetsLatencyBudget } from "../latency";
import { getModelById } from "../models";
import { checkCriteria, criterionWeight, hasBlockingCheck, hasCheckFailure } from "./check-policy";
import { type Decision } from "./decision-schema";
import { type caseVotes, opposite, sides, type verifiedClaims } from "./evidence";
import { caseRunKey } from "./identity";
import { type Comparison } from "./schemas";

type Quality = Decision["rows"][number]["quality"];

export function weightedAffectedRuns(quality: Quality, language: string) {
  const runs = new Map<string, number>();

  for (const metric of quality.filter(
    (entry) => entry.language === language && entry.weight !== null,
  )) {
    for (const entry of metric.affected) {
      const key = caseRunKey(entry);
      runs.set(key, Math.max(runs.get(key) ?? 0, metric.weight ?? 1));
    }
  }

  return runs;
}

function affectedRuns(runs: Quality[number]["affected"]) {
  return new Map(runs.map(({ caseId, run }) => [caseRunKey({ caseId, run }), { caseId, run }]));
}

export function deliveryTable(
  comparison: Comparison,
  cases: ReturnType<typeof caseVotes>,
  claims: ReturnType<typeof verifiedClaims>,
) {
  const { manifest } = comparison;
  const rules = manifest.priorities.comparison;
  const languages = [...new Set(cases.map((item) => item.language))];
  const failedChecks = comparison.checks.filter(hasCheckFailure);

  const missing = manifest.runsCompared.filter(
    (record) => (Boolean(manifest.variants.incumbent) && !record.incumbent) || !record.challenger,
  ).length;

  return sides
    .filter((subject) => manifest.variants[subject])
    .map((subject) => {
      const slots = manifest.runsCompared.flatMap((record) =>
        record[subject] ? [record[subject]] : [],
      );

      const failures = manifest.runsCompared.flatMap((record) =>
        record.failures.filter((failure) => failure.side === subject),
      );

      const languagesByCase = new Map(cases.map((item) => [item.caseId, item.language]));
      const production = sideProductionTier(comparison, subject);

      const delivery = measureDelivery({
        paired: Boolean(manifest.variants.incumbent),
        production,
        runs: manifest.runsCompared,
        subject,
      });

      const deliveryByLanguage = Object.fromEntries(
        languages.map((language) => {
          const measured = manifest.runsCompared.filter(
            (run) => languagesByCase.get(run.caseId) === language,
          );

          return [
            language,
            measureDelivery({
              paired: Boolean(manifest.variants.incumbent),
              production,
              runs: measured,
              subject,
            }),
          ];
        }),
      );

      const quality: Quality = languages.flatMap((language) => [
        ...manifest.criteria.map(({ id: criterion }) => {
          const relevant = claims.filter(
            (claim) =>
              cases.some((item) => item.caseId === claim.caseId && item.language === language) &&
              claim.observation.criterion === criterion,
          );

          const onSide = (value: typeof subject) =>
            affectedRuns(
              relevant.filter(
                (claim) =>
                  claim.finding === "holds for both" ||
                  (claim.finding === "holds" && claim.side === value),
              ),
            );

          const affected = [...onSide(subject).values()];
          const other = onSide(opposite(subject));

          const ownerAffected = [
            ...affectedRuns(
              relevant.filter((claim) => claim.source === "owner" && claim.side === subject),
            ).values(),
          ];

          return {
            affected,
            both: affected.filter((run) => other.has(caseRunKey(run))),
            criterion,
            language,
            ...(ownerAffected.length > 0 && { ownerAffected }),
            weight: criterionWeight(rules, criterion),
          };
        }),
        ...checkFailures({
          checks: failedChecks.filter((check) => languagesByCase.get(check.caseId) === language),
          language,
          rules,
          subject,
          taskId: manifest.taskId,
        }),
      ]);

      const disqualified =
        quality.some(
          (qualityRow) =>
            qualityRow.affected.length > 0 && !qualityRow.check && qualityRow.weight === null,
        ) ||
        comparison.checks.some((check) => check.side === subject && hasBlockingCheck(check)) ||
        failures.some((failure) => failure.reason === "schema") ||
        (missing === 0 &&
          slots.length > 0 &&
          meetsLatencyBudget({
            budget: manifest.latencyBudget ?? undefined,
            latency: delivery.latency,
          }) === false);

      return {
        attempted: slots.length + failures.length,
        casesByLanguage: Object.fromEntries(
          languages.map((languageCode) => [
            languageCode,
            cases.filter((item) => item.language === languageCode).length,
          ]),
        ),
        costPer1000: delivery.costPer1000,
        date: manifest.date,
        deliveryByLanguage,
        losses: cases.filter((item) => item.result === opposite(subject)).length,
        ...(delivery.latency?.measuredAt && {
          measuredLatency: {
            p50: delivery.latency.p50,
            p95: delivery.latency.p95,
            tier: delivery.latency.measuredAt,
          },
        }),
        missingMatches: missing,
        p50: delivery.p50,
        p95: delivery.p95,
        quality,
        side: subject,
        status: disqualified ? ("disqualified" as const) : ("eligible" as const),
        succeeded: slots.length,
        ties: cases.filter((item) => item.result === "tie").length,
        unresolved: cases.filter((item) => item.result === "unresolved").length,
        weightedMajorsByLanguage: Object.fromEntries(
          languages.map((language) => [
            language,
            [...weightedAffectedRuns(quality, language).values()].reduce(
              (sum, weight) => sum + weight,
              0,
            ),
          ]),
        ),
        wins: cases.filter((item) => item.result === subject).length,
      };
    });
}

function checkFailures({
  checks,
  language,
  rules,
  subject,
  taskId,
}: {
  checks: Comparison["checks"];
  language: string;
  rules: Comparison["manifest"]["priorities"]["comparison"];
  subject: (typeof sides)[number];
  taskId: string;
}) {
  const findings = checks.flatMap((check) =>
    (check.criteria ?? checkCriteria(taskId, check.name)).map((criterion) => ({
      check,
      criterion,
    })),
  );

  return [...new Set(findings.map(({ criterion }) => criterion))].map((criterion) => {
    const onSide = (side: typeof subject) =>
      affectedRuns(
        findings
          .filter((item) => item.criterion === criterion && item.check.side === side)
          .map((item) => item.check),
      );

    const affected = [...onSide(subject).values()];
    const other = onSide(opposite(subject));

    return {
      affected,
      both: affected.filter((run) => other.has(caseRunKey(run))),
      check: true as const,
      criterion,
      language,
      weight:
        rules?.weights?.[criterion] ??
        (findings.some((item) => item.criterion === criterion && item.check.name === "answer keys")
          ? 3
          : 1),
    };
  });
}

/** The tier production runs the side's model at; unset for a model no longer listed. */
function sideProductionTier(comparison: Comparison, subject: (typeof sides)[number]) {
  const { taskId, variants } = comparison.manifest;
  const model = getModelById(variants[subject]?.model ?? "");

  return model && taskId in TASK_WAITS
    ? productionTier({ modelId: model.gatewayModelId, taskId: taskId as keyof typeof TASK_WAITS })
    : undefined;
}

/**
 * Waits measured at another tier than production's never stand in for the learner's, so p50 and
 * p95 stay unknown and only the budget check reads them. A slot sealed before slots named their
 * tier ran at production's.
 */
function measureDelivery({
  paired,
  production,
  runs,
  subject,
}: {
  paired: boolean;
  production: ReturnType<typeof sideProductionTier>;
  runs: Comparison["manifest"]["runsCompared"];
  subject: (typeof sides)[number];
}) {
  const matched = runs
    .filter((run) => run.challenger && (!paired || run.incumbent))
    .flatMap((run) => (run[subject] ? [run[subject]] : []));

  const failedCost = runs
    .flatMap((run) => run.failures.filter((failure) => failure.side === subject))
    .reduce((sum, fail) => sum + fail.costUsd, 0);

  const cost = matched.reduce((sum, slot) => sum + slot.costUsd, failedCost);

  const latency = summarizeRunLatency({
    production,
    runs: matched.map((slot) => ({
      durationMs: slot.durationMs,
      tier: slot.latencyTier ?? production ?? "standard",
    })),
  });

  const learner = latency && !latency.measuredAt ? latency : null;

  return {
    costPer1000: matched.length > 0 ? (cost * 1000) / matched.length : null,
    latency,
    p50: learner?.p50 ?? null,
    p95: learner?.p95 ?? null,
    successful: matched.length,
  };
}
