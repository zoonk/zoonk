import { type Situation, type SituationChoice } from "../steps/contract/simulation-content";
import {
  type Ended,
  carriedStarts,
  describe,
  describeContext,
  enumerate,
  ruleOptions,
} from "./situation-enumerate";
import { readSituationValue, sameSituationValue } from "./situation-readings";
import { type SituationRunContext, runSituation } from "./situation-run";
import { getSituationShapeIssues } from "./situation-shape";

/** Past this many complete runs a situation is refused, never sampled: the author coarsens its steps. */
const SITUATION_COMBINATION_BUDGET = 20_000;

type SituationIssueCode =
  | "bounds"
  | "invalidPath"
  | "margin"
  | "noOutcome"
  | "pending"
  | "rounding"
  | "ruleProtectsNothing"
  | "shape"
  | "soundReachesBite"
  | "taggedFlipKeepsBite"
  | "temptingMissesBite"
  | "tooManyCombinations"
  | "twistAnswer"
  | "twistTrivial"
  | "unreachableOutcome";

type SituationIssue = { code: SituationIssueCode; message: string };

function flagIssues(run: Ended, label: string): SituationIssue[] {
  const seen = new Set<string>();

  return run.state.flags.flatMap((flag) => {
    if (seen.has(flag.kind)) {
      return [];
    }

    seen.add(flag.kind);
    return [{ code: flag.kind, message: `${label}: ${flag.message}` }];
  });
}

function exhaustiveIssues(situation: Situation): SituationIssue[] {
  const issues: SituationIssue[] = [];
  const invalid: string[] = [];
  const reached = new Set<string>();
  const budget = { left: SITUATION_COMBINATION_BUDGET };

  const contexts = carriedStarts(situation).flatMap((starts) =>
    ruleOptions(situation).map((rule) => ({ rule, starts })),
  );

  for (const context of contexts) {
    const complete = enumerate(
      situation,
      [],
      {
        budget,
        context,
        onEnd: (run, choices) => {
          reached.add(run.outcome.id);
          issues.push(...flagIssues(run, `${describe(choices)}${describeContext(context)}`));
        },
      },
      invalid,
    );

    if (!complete) {
      return [
        {
          code: "tooManyCombinations",
          message: `More than ${SITUATION_COMBINATION_BUDGET} runs: use fewer or coarser steps`,
        },
      ];
    }
  }

  for (const outcome of situation.outcomes) {
    if (!reached.has(outcome.id)) {
      issues.push({ code: "unreachableOutcome", message: `No run ends in "${outcome.id}"` });
    }
  }

  const noOutcome = invalid.map((message) => ({ code: "noOutcome" as const, message }));

  return dedupe([...noOutcome, ...issues]);
}

function dedupe(issues: SituationIssue[]): SituationIssue[] {
  const seen = new Set<string>();

  return issues.filter((issue) => {
    const key = `${issue.code}:${issue.message}`;
    const fresh = !seen.has(key);
    seen.add(key);
    return fresh;
  });
}

function endOf(
  situation: Situation,
  choices: readonly SituationChoice[],
  context: SituationRunContext = {},
): Ended | string {
  const result = runSituation(situation, choices, context);

  if (result.status === "ended") {
    return result;
  }

  return result.status === "invalid" ? result.error : `It stops at beat "${result.beat.id}"`;
}

function isBite(run: Ended): boolean {
  return run.outcome.kind === "bite";
}

/** Swaps each tagged choice of the tempting path for the sound path's at that beat. */
function flipTagged(situation: Situation): SituationChoice[] {
  return situation.paths.tempting.map((choice) =>
    choice.tagged
      ? (situation.paths.sound.find((sound) => sound.beat === choice.beat) ?? choice)
      : choice,
  );
}

function pathIssues(situation: Situation): SituationIssue[] {
  const issues: SituationIssue[] = [];
  const tempting = endOf(situation, situation.paths.tempting);
  const sound = endOf(situation, situation.paths.sound);
  const flipped = endOf(situation, flipTagged(situation));

  if (typeof tempting === "string") {
    issues.push({ code: "invalidPath", message: `Tempting path: ${tempting}` });
  } else if (!isBite(tempting)) {
    issues.push({
      code: "temptingMissesBite",
      message: `The tempting path ends in "${tempting.outcome.id}", not a bite`,
    });
  }

  if (typeof sound === "string") {
    issues.push({ code: "invalidPath", message: `Sound path: ${sound}` });
  } else if (isBite(sound)) {
    issues.push({ code: "soundReachesBite", message: "The sound path reaches the bite" });
  }

  if (typeof flipped === "string") {
    issues.push({
      code: "invalidPath",
      message: `Tempting path with tagged moves flipped: ${flipped}`,
    });
  } else if (isBite(flipped)) {
    issues.push({
      code: "taggedFlipKeepsBite",
      message: "Flipping only the tagged moves still reaches the bite",
    });
  }

  return issues;
}

function ruleIssues(situation: Situation): SituationIssue[] {
  return situation.ruleSlots.flatMap((slot): SituationIssue[] => {
    const context = { facts: slot.practice.facts };
    const without = endOf(situation, slot.practice.choices, context);

    if (typeof without === "string") {
      return [{ code: "invalidPath", message: `Rule "${slot.id}" practice case: ${without}` }];
    }

    const protects = ruleOptions(situation).some((rule) => {
      if (!rule || rule.slot !== slot.id) {
        return false;
      }

      const withRule = endOf(situation, slot.practice.choices, { ...context, rule });
      return isBite(without) && typeof withRule !== "string" && !isBite(withRule);
    });

    return protects
      ? []
      : [
          {
            code: "ruleProtectsNothing",
            message: `Rule "${slot.id}" never turns the practice case's bite into a safe end`,
          },
        ];
  });
}

function plans(situation: Situation, context: SituationRunContext): Ended[] {
  const ends: Ended[] = [];

  enumerate(
    situation,
    [],
    { budget: { left: SITUATION_COMBINATION_BUDGET }, context, onEnd: (run) => ends.push(run) },
    [],
  );

  return ends;
}

function twistIssues(situation: Situation): SituationIssue[] {
  return situation.twists.flatMap((twist): SituationIssue[] => {
    if (twist.kind === "plan") {
      const ends = plans(situation, { facts: twist.facts });
      const passing = ends.filter((run) => twist.accept.includes(run.outcome.id)).length;

      if (passing === 0) {
        return [{ code: "twistAnswer", message: `Twist "${twist.id}": no plan passes` }];
      }

      if (passing === ends.length) {
        return [{ code: "twistTrivial", message: `Twist "${twist.id}": every plan passes` }];
      }

      return [];
    }

    const run = endOf(situation, twist.choices, { facts: twist.facts });

    if (typeof run === "string") {
      return [{ code: "invalidPath", message: `Twist "${twist.id}": ${run}` }];
    }

    const value = readSituationValue(situation, run.state, twist.reading);

    const matches = twist.options.filter(
      (option) => value !== null && sameSituationValue(option.value, value),
    );

    return matches.length === 1
      ? flagIssues(run, `Twist "${twist.id}"`)
      : [
          {
            code: "twistAnswer",
            message: `Twist "${twist.id}": the run reads ${value}; exactly one option must hold it`,
          },
        ];
  });
}

/**
 * @public The lesson gate's check for a written situation, before it publishes.
 *
 * Proves a situation before it publishes: every supported combination of moves, inputs, carried
 * values and rule values runs to an outcome inside its bounds and floors, away from rounding and
 * comparison boundaries; every outcome is reachable; the tempting path bites and the sound one
 * doesn't; flipping only the tagged moves flips it; each rule protects one paired run; each twist
 * has one right answer (predict) or passes some plans and not all (plan).
 */
export function validateSituation(situation: Situation): SituationIssue[] {
  const shape = getSituationShapeIssues(situation);

  if (shape.length > 0) {
    return shape.map((issue) => ({ code: "shape", message: issue.message }));
  }

  const exhaustive = exhaustiveIssues(situation);

  if (exhaustive.some((issue) => issue.code === "tooManyCombinations")) {
    return exhaustive;
  }

  return [
    ...exhaustive,
    ...pathIssues(situation),
    ...ruleIssues(situation),
    ...twistIssues(situation),
  ];
}
