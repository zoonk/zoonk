import { summarizeRunLatency } from "../eval-tier";
import { meetsLatencyBudget } from "../latency";
import { SEAT_TIER } from "../types";
import { hasBlockingCheck, hasCheckFailure } from "./check-policy";
import {
  type CaseVotes,
  type VerifiedClaim,
  acceptedReads,
  canAdjudicate,
  caseVotes,
  readerPreferences,
  readerRecords,
  sides,
  uncheckedAnswerKeys,
  verifiedClaims,
} from "./evidence";
import { caseRunKey } from "./identity";
import { type Comparison } from "./schemas";
import { humanizeKey } from "./words";

type Side = (typeof sides)[number];
type Run = Comparison["manifest"]["runsCompared"][number];

/** One way an output fell short: a verified major problem, or a failed check. */
type Flaw = { key: string; label: string; language: string; side: Side };

export type FlawRow = Pick<Flaw, "label" | "language"> & { runs: Record<Side, number> };

function isMatched({ manifest }: Comparison, run: Run): boolean {
  return Boolean(run.challenger && (!manifest.variants.incumbent || run.incumbent));
}

/** A finding on a run with no pair says nothing about the other side, so only matched runs count. */
function listFlaws(comparison: Comparison, claims: VerifiedClaim[]): Flaw[] {
  const { manifest } = comparison;

  const languages = new Map(manifest.cases.map(({ id, language }) => [id, language]));
  const labels = new Map(manifest.criteria.map(({ id, label }) => [id, label]));

  const matched = new Set(
    manifest.runsCompared.filter((run) => isMatched(comparison, run)).map((run) => caseRunKey(run)),
  );

  const problems = claims.flatMap((claim) => {
    const both = claim.finding === "holds for both";
    const holders = both ? sides : sides.filter((side) => side === claim.side);

    return both || claim.finding === "holds"
      ? holders.map((side) => ({
          label: labels.get(claim.observation.criterion) ?? claim.observation.criterion,
          run: claim,
          side,
        }))
      : [];
  });

  const failures = comparison.checks.filter(hasCheckFailure).flatMap((check) => {
    const criteria = check.criteria?.map((id) => `${labels.get(id) ?? id} (${check.name})`) ?? [];

    return (criteria.length > 0 ? criteria : [humanizeKey(check.name)]).map((label) => ({
      label,
      run: check,
      side: check.side,
    }));
  });

  return [...problems, ...failures]
    .map(({ label, run, side }) => ({
      key: caseRunKey(run),
      label,
      language: languages.get(run.caseId) ?? "unknown",
      side,
    }))
    .filter(({ key }) => matched.has(key));
}

function countRuns(flaws: Flaw[]): Record<Side, number> {
  const count = (side: Side) =>
    new Set(flaws.filter((flaw) => flaw.side === side).map((flaw) => flaw.key)).size;

  return { challenger: count("challenger"), incumbent: count("incumbent") };
}

function summarizeFlaws(flaws: Flaw[]): { rows: FlawRow[]; total: FlawRow[] } {
  const total = [...Map.groupBy(flaws, ({ language }) => language)].map(([language, group]) => ({
    label: "Any",
    language,
    runs: countRuns(group),
  }));

  const rows = [
    ...Map.groupBy(flaws, ({ label, language }) => JSON.stringify([language, label])).values(),
  ].flatMap((group) =>
    group[0]
      ? [{ label: group[0].label, language: group[0].language, runs: countRuns(group) }]
      : [],
  );

  const byName = (left: FlawRow, right: FlawRow) =>
    left.language.localeCompare(right.language) || left.label.localeCompare(right.label);

  return { rows: rows.toSorted(byName), total: total.toSorted(byName) };
}

/**
 * Waits measured at another tier than production's never stand in for the learner's, so p50 and
 * p95 stay unknown and only the budget check reads them. A slot sealed before slots recorded their
 * wait ran at production's tier. The API's runs price a side when it has any, as in `eval:run`.
 */
function measureDelivery(comparison: Comparison, side: Side) {
  const runs = comparison.manifest.runsCompared;

  const matched = runs
    .filter((run) => isMatched(comparison, run))
    .flatMap((run) => run[side] ?? []);

  const failedCost = runs
    .flatMap((run) => run.failures.filter((failure) => failure.side === side))
    .reduce((sum, failure) => sum + failure.costUsd, 0);

  const apiRuns = matched.filter((slot) => slot.wait?.tier !== SEAT_TIER);
  const priced = apiRuns.length > 0 ? apiRuns : matched;
  const cost = priced.reduce((sum, slot) => sum + slot.costUsd, failedCost);

  const latency = summarizeRunLatency(
    matched.map((slot) => ({
      durationMs: slot.durationMs,
      ...(slot.wait ?? { provesMeet: true, provesMiss: true, tier: "standard" as const }),
    })),
  );

  return {
    costPer1000: priced.length > 0 ? (cost * 1000) / priced.length : null,
    latency,
    pricedOnSeat: matched.length > 0 && apiRuns.length === 0,
  };
}

/** What production couldn't use at all, whatever the readers preferred. */
function listHardFailures(
  { checks, manifest }: Comparison,
  { latency, side }: { latency: ReturnType<typeof measureDelivery>["latency"]; side: Side },
): string[] {
  const blocked = checks.filter((check) => check.side === side && hasBlockingCheck(check));

  const schema = manifest.runsCompared
    .flatMap((run) => run.failures)
    .filter((failure) => failure.side === side && failure.reason === "schema");

  const misses =
    meetsLatencyBudget({ budget: manifest.latencyBudget ?? undefined, latency }) === false;

  return [
    blocked.length > 0 && `${blocked.length} unusable`,
    schema.length > 0 && `${schema.length} broke the schema`,
    misses &&
      `over the wait budget (${manifest.latencyBudget?.p50} / ${manifest.latencyBudget?.p95} s)`,
  ].filter((item) => typeof item === "string");
}

function summarizeSide({
  cases,
  claims,
  comparison,
  side,
}: {
  cases: CaseVotes[];
  claims: VerifiedClaim[];
  comparison: Comparison;
  side: Side;
}) {
  const { runsCompared } = comparison.manifest;
  const { costPer1000, latency, pricedOnSeat } = measureDelivery(comparison, side);
  const outputs = runsCompared.filter((run) => run[side]).length;
  const failures = runsCompared.flatMap((run) => run.failures).filter((run) => run.side === side);

  return {
    attempted: outputs + failures.length,
    costPer1000,
    failures: [...Map.groupBy(failures, ({ reason }) => reason)].map(([reason, group]) => ({
      count: group.length,
      reason,
    })),
    hardFailures: listHardFailures(comparison, { latency, side }),
    latency,
    outputs,
    preferred: cases.filter((item) => item.result === side),
    pricedOnSeat,
    unverified: claims.filter((claim) => claim.side === side && claim.finding === "unsure").length,
  };
}

/** What a reader of the table should know is still missing, and how to get it. */
function listGaps({ cases, comparison }: { cases: CaseVotes[]; comparison: Comparison }): string[] {
  const { manifest } = comparison;

  if (!manifest.variants.incumbent) {
    return [];
  }

  const unmatched = manifest.runsCompared.filter((run) => !isMatched(comparison, run)).length;
  const unread = cases.filter((item) => item.missingReaders.length > 0).length;
  const split = cases.filter((item) => canAdjudicate(manifest, item) && !item.owner).length;
  const keys = uncheckedAnswerKeys(comparison).length;

  const weighsWait = Boolean(manifest.latencyBudget) || manifest.priorities.first === "latency";

  const unmeasured = sides.some((side) => {
    const { latency } = measureDelivery(comparison, side);
    return !latency || Boolean(latency.measuredAt);
  });

  return [
    unmatched > 0 &&
      `${unmatched} of ${manifest.runsCompared.length} runs have no pair, so nothing here counts them (eval:comparison case shows which side is missing).`,
    keys > 0 && `${keys} outputs have unchecked answer keys: resume eval:compare.`,
    unread > 0 &&
      `${unread} of ${cases.length} cases lack a reader: resume eval:compare, with a new --attempt after a failed read.`,
    split > 0 &&
      `The readers left ${split} of ${cases.length} cases unresolved. The owner's blind read settles them.`,
    manifest.priorities.distribution === "shared" &&
      cases.every((item) => !item.owner) &&
      "This content is shared, so the owner reads the decisive cases blind before a switch.",
    weighsWait &&
      unmeasured &&
      "The learner's wait matters here and wasn't measured on both sides at the production tier.",
  ].filter((item) => typeof item === "string");
}

/** Every fact a person needs to choose between two variants. It never chooses. */
export function summarize(comparison: Comparison) {
  const { manifest } = comparison;
  const reads = acceptedReads(comparison);
  const cases = caseVotes(comparison, reads);
  const claims = verifiedClaims(comparison);

  const side = (name: Side) =>
    manifest.variants[name] ? summarizeSide({ cases, claims, comparison, side: name }) : null;

  return {
    cases,
    flaws: summarizeFlaws(listFlaws(comparison, claims)),
    gaps: listGaps({ cases, comparison }),
    matched: manifest.runsCompared.filter((run) => isMatched(comparison, run)),
    preferences: readerPreferences({ manifest, reads }),
    readers: readerRecords({ cases, comparison, reads }),
    sides: { challenger: side("challenger"), incumbent: side("incumbent") },
  };
}

export type Summary = ReturnType<typeof summarize>;
export type SideSummary = NonNullable<Summary["sides"][Side]>;
