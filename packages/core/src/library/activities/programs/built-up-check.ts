import { isDeepStrictEqual } from "node:util";
import { type ActivityStepContent } from "../activity-templates";
import { type GapStep, fillGap } from "../templates/_utils/gap-steps";
import { issue } from "../templates/_utils/template-helpers";
import { type ProgramCheck, runIssues } from "./program-check";
import { type SandboxLanguage } from "./program-languages";
import { type ProgramKind } from "./program-limits";
import { type ProgramRun } from "./program-runs";
import { type ProgramJob } from "./run-programs";

/** What a run prints or finds, drawn whole on a phone. */
type Shown = string | { rows: readonly unknown[] };

const MAX_SHOWN_LINES = 40;
const MAX_SHOWN_TEXT = 4000;

function sizeIssues(shown: Shown | undefined, path: string, what: string) {
  const lines = typeof shown === "string" ? shown.split("\n") : (shown?.rows ?? []);

  return lines.length > MAX_SHOWN_LINES || JSON.stringify(lines).length > MAX_SHOWN_TEXT
    ? [
        issue(
          "programFails",
          path,
          `${what} shows more than a phone's screen can hold (${MAX_SHOWN_LINES} short lines or rows). Use less data`,
        ),
      ]
    : [];
}

export function sameResultIssue(piece: string, path: string) {
  return issue(
    "missingInteraction",
    path,
    `${JSON.stringify(piece)} shows the same as the right piece, so it isn't wrong. Give a piece that shows something else`,
  );
}

type BuiltUpStep<TShown> = Omit<GapStep, "others"> & {
  others: (GapStep["others"][number] & { shows?: TShown })[];
  shows?: TShown;
};

/**
 * A program that grows one piece at a time: the example and every right piece have to run, a wrong
 * one has to show something else, and what each showed is stored for the turn that draws it.
 */
export function builtUpCheck<TShown extends Shown>({
  example,
  job,
  kind,
  read,
  steps,
  toContent,
}: {
  example: string | undefined;
  job: (code: string) => ProgramJob;
  kind: ProgramKind | SandboxLanguage;
  read: (run: ProgramRun) => TShown | undefined;
  steps: readonly BuiltUpStep<TShown>[];
  toContent: (shown: {
    example: TShown | undefined;
    last: TShown | undefined;
    steps: BuiltUpStep<TShown>[];
  }) => ActivityStepContent;
}): ProgramCheck {
  const programs = steps.flatMap(({ answer, code, others }, index) => [
    { code: fillGap(code, answer), index, other: null },
    ...others.map(({ text }, other) => ({ code: fillGap(code, [text]), index, other })),
  ]);

  const split = (runs: readonly ProgramRun[]) => {
    const [first, ...rest] = example === undefined ? [undefined, ...runs] : runs;

    const find = (index: number, other: number | null) =>
      rest[programs.findIndex((program) => program.index === index && program.other === other)];

    return { find, first };
  };

  const show = (run: ProgramRun | undefined) => (run ? read(run) : undefined);

  return {
    fill: (runs) => {
      const { find, first } = split(runs);

      return toContent({
        example: show(first),
        last: show(find(steps.length - 1, null)),
        steps: steps.map((step, index) => ({
          ...step,
          others: step.others.map((other, place) => ({
            ...other,
            shows: show(find(index, place)),
          })),
          shows: show(find(index, null)),
        })),
      });
    },
    jobs: [...(example === undefined ? [] : [{ code: example }]), ...programs].map(({ code }) =>
      job(code),
    ),
    judge: (runs) => {
      const { find, first } = split(runs);

      return [
        ...runIssues({ kind, path: "fields.example.code", run: first, what: "The example" }),
        ...sizeIssues(show(first), "fields.example.code", "The example"),
        ...(show(find(steps.length - 1, null)) === ""
          ? [
              issue(
                "programFails",
                `fields.steps.${steps.length - 1}`,
                "The finished program shows nothing. End on one that prints something",
              ),
            ]
          : []),
        ...steps.flatMap(({ others }, index) => {
          const path = `fields.steps.${index}`;
          const right = find(index, null);

          return [
            ...runIssues({ kind, path, run: right, what: "The step with its right pieces" }),
            ...sizeIssues(show(right), path, "The step with its right pieces"),
            ...others.flatMap(({ text }, place) =>
              sizeIssues(show(find(index, place)), `${path}.others.${place}`, JSON.stringify(text)),
            ),
            ...others.flatMap(({ text }, place) =>
              right?.status === "done" && isDeepStrictEqual(show(find(index, place)), show(right))
                ? [sameResultIssue(text, `${path}.others.${place}`)]
                : [],
            ),
          ];
        }),
      ];
    },
  };
}
