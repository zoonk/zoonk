import { isDeepStrictEqual } from "node:util";
import { type ActivityStepContent } from "../activity-templates";
import { type GapStep, fillGap } from "../templates/_utils/gap-steps";
import { issue } from "../templates/_utils/template-helpers";
import { type ProgramCheck, runIssues } from "./program-check";
import { type SandboxLanguage } from "./program-languages";
import { type ProgramKind } from "./program-limits";
import { type ProgramRun } from "./program-runs";
import { type ProgramJob } from "./run-programs";

type BuiltUpStep<TShown> = Omit<GapStep, "others"> & {
  others: (GapStep["others"][number] & { shows?: TShown })[];
  shows?: TShown;
};

/**
 * A program that grows one piece at a time: the example and every right piece have to run, a wrong
 * one has to show something else, and what each showed is stored for the turn that draws it.
 */
export function builtUpCheck<TShown extends object | string>({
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
        ...steps.flatMap(({ others }, index) => {
          const path = `fields.steps.${index}`;
          const right = find(index, null);

          return [
            ...runIssues({ kind, path, run: right, what: "The step with its right pieces" }),
            ...others.flatMap(({ text }, place) =>
              right?.status === "done" && isDeepStrictEqual(show(find(index, place)), show(right))
                ? [
                    issue(
                      "missingInteraction",
                      `${path}.others.${place}`,
                      `${JSON.stringify(text)} shows the same as the right piece, so it isn't wrong. Give a piece that shows something else`,
                    ),
                  ]
                : [],
            ),
          ];
        }),
      ];
    },
  };
}
