import { type ChapterCase } from "../steps/contract/chapter-case-content";
import { type SituationChoice } from "../steps/contract/simulation-content";
import { getChapterCaseShapeIssues } from "./chapter-case-shape";
import { type CaseSituation, caseSituation } from "./chapter-case-situation";
import { type Ended, describe, enumerate } from "./situation-enumerate";

export const CASE_DECISIONS = { max: 4, min: 2 } as const;

const CASE_PATH_BUDGET = 1000;

export type CasePath = { choices: SituationChoice[]; run: Ended<CaseSituation> };

type CaseIssue = { message: string; path: (number | string)[] };

/** Every way through the case, or null when it holds more than the budget. */
export function listCasePaths(value: ChapterCase): { invalid: string[]; paths: CasePath[] | null } {
  const paths: CasePath[] = [];
  const invalid: string[] = [];

  const complete = enumerate(
    caseSituation(value),
    [],
    {
      budget: { left: CASE_PATH_BUDGET },
      context: {},
      onEnd: (run, choices) => paths.push({ choices, run }),
    },
    invalid,
  );

  return { invalid, paths: complete ? paths : null };
}

function pathIssues(value: ChapterCase): CaseIssue[] {
  const { invalid, paths } = listCasePaths(value);

  if (!paths) {
    return [{ message: `More than ${CASE_PATH_BUDGET} paths`, path: ["beats"] }];
  }

  const reached = new Set(
    paths.flatMap((item) => [...item.choices.map((choice) => choice.beat), item.run.outcome.id]),
  );

  const { max, min } = CASE_DECISIONS;

  return [
    ...invalid.map((message) => ({ message, path: ["beats"] })),
    ...paths
      .filter((item) => item.choices.length < min || item.choices.length > max)
      .slice(0, 1)
      .map((item) => ({
        message: `Every path must end after ${min} to ${max} decisions: ${describe(item.choices)} takes ${item.choices.length}`,
        path: ["beats"],
      })),
    ...paths.flatMap((item) =>
      item.run.state.flags.map((flag) => ({
        message: `${describe(item.choices)}: ${flag.message}`,
        path: ["meters"],
      })),
    ),
    ...[...value.beats, ...value.outcomes]
      .filter((item) => !reached.has(item.id))
      .map((item) => ({
        message: `"${item.id}" can't be reached from the start`,
        path: ["beats"],
      })),
  ];
}

/** @public The publication check: every path ends in an outcome after 2 to 4 decisions. */
export function validateChapterCase(value: ChapterCase): CaseIssue[] {
  const shape = getChapterCaseShapeIssues(value);
  return shape.length > 0 ? shape : pathIssues(value);
}
