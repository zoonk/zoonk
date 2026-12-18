import {
  type Situation,
  type SituationChoice,
  type SituationTwist,
} from "../steps/contract/simulation-content";
import { drawingIssues } from "./situation-drawing-validate";
import {
  type Ended,
  describe,
  describeContext,
  enumerate,
  ruleOptions,
  startContexts,
} from "./situation-enumerate";
import { readSituationValue, sameSituationValue } from "./situation-readings";
import { type SituationRunContext, runSituation } from "./situation-run";
import { getSituationShapeIssues } from "./situation-shape";

const SITUATION_COMBINATION_BUDGET = 20_000;

type SituationIssueCode =
  | "bounds"
  | "drawing"
  | "drawingHidesOutcome"
  | "invalidPath"
  | "margin"
  | "noOutcome"
  | "outcomeNumber"
  | "pending"
  | "rounding"
  | "ruleProtectsNothing"
  | "shape"
  | "soundReachesBite"
  | "taggedFlipKeepsBite"
  | "temptingMissesBite"
  | "tooManyCombinations"
  | "twistAcceptsBite"
  | "twistAnswer"
  | "twistRefusesSound"
  | "twistTrivial"
  | "unreachableOutcome";

type SituationIssue = { code: SituationIssueCode; message: string };

const TOO_MANY_COMBINATIONS: SituationIssue = {
  code: "tooManyCombinations",
  message: `More than ${SITUATION_COMBINATION_BUDGET} runs: use fewer or coarser steps`,
};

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

  const contexts = startContexts(situation).flatMap((start) =>
    ruleOptions(situation).map((rule) => ({ ...start, rule })),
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
      return [TOO_MANY_COMBINATIONS];
    }
  }

  for (const twist of situation.twists) {
    const context = { facts: twist.facts };
    const onEnd = (run: Ended) => reached.add(run.outcome.id);

    if (!enumerate(situation, [], { budget, context, onEnd }, [])) {
      return [TOO_MANY_COMBINATIONS];
    }
  }

  for (const outcome of situation.outcomes) {
    if (!reached.has(outcome.id)) {
      issues.push({
        code: "unreachableOutcome",
        message: `No run ends in "${outcome.id}", on the situation's facts or a twist's`,
      });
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

/** Code fills an outcome's numbers from the run, so its words hold on a twist's facts too. */
function outcomeNumberIssues(situation: Situation): SituationIssue[] {
  return situation.outcomes.flatMap((outcome): SituationIssue[] =>
    /\d/u.test(`${outcome.title} ${outcome.text}`)
      ? [
          {
            code: "outcomeNumber",
            message: `Outcome "${outcome.id}" writes a number: write each value as {name} (a quantity or fact id) and the turn as {turn}, so code fills it from the run`,
          },
        ]
      : [],
  );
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

function plans(situation: Situation, context: SituationRunContext) {
  const ends: Ended[] = [];
  const invalid: string[] = [];

  enumerate(
    situation,
    [],
    { budget: { left: SITUATION_COMBINATION_BUDGET }, context, onEnd: (run) => ends.push(run) },
    invalid,
  );

  return { ends, invalid };
}

function planTwistIssues(
  situation: Situation,
  twist: Extract<SituationTwist, { kind: "plan" }>,
): SituationIssue[] {
  const { ends, invalid } = plans(situation, { facts: twist.facts });

  if (invalid.length > 0) {
    return invalid.map((message) => ({
      code: "invalidPath",
      message: `Twist "${twist.id}": ${message}`,
    }));
  }

  const bite = situation.outcomes.find(
    (outcome) => outcome.kind === "bite" && twist.accept.includes(outcome.id),
  );

  const bites: SituationIssue[] = bite
    ? [
        {
          code: "twistAcceptsBite",
          message: `Twist "${twist.id}": "${bite.id}" is the bite, so a plan that ends there must fail`,
        },
      ]
    : [];

  return [...bites, ...acceptedIssues(twist, ends)];
}

function acceptedIssues(
  twist: Extract<SituationTwist, { kind: "plan" }>,
  ends: Ended[],
): SituationIssue[] {
  const passing = ends.filter((run) => twist.accept.includes(run.outcome.id)).length;

  if (passing === 0) {
    return [{ code: "twistAnswer", message: `Twist "${twist.id}": no plan passes` }];
  }

  if (passing === ends.length) {
    return [{ code: "twistTrivial", message: `Twist "${twist.id}": every plan passes` }];
  }

  const refused = ends.find(
    (run) => run.outcome.kind === "sound" && !twist.accept.includes(run.outcome.id),
  );

  return refused
    ? [
        {
          code: "twistRefusesSound",
          message: `Twist "${twist.id}": a plan that ends in "${refused.outcome.id}", a sound end, fails. Accept every sound end, or ask a predict twist when that makes every plan pass`,
        },
      ]
    : [];
}

function twistIssues(situation: Situation): SituationIssue[] {
  return situation.twists.flatMap((twist): SituationIssue[] => {
    if (twist.kind === "plan") {
      return planTwistIssues(situation, twist);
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
 * The lesson gate's check before a situation publishes. Exhaustive over every move, input,
 * carried start and rule value, so a situation too big to run whole is refused, never sampled.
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
    ...outcomeNumberIssues(situation),
    ...pathIssues(situation),
    ...drawingIssues(situation),
    ...ruleIssues(situation),
    ...twistIssues(situation),
  ];
}
