import {
  assembleChallengeCase,
  draftEmptyScript,
} from "@zoonk/ai/tasks/challenge/assemble-challenge-case";
import {
  type BoundChallengePlan,
  type ChallengePlan,
} from "@zoonk/ai/tasks/challenge/challenge-plan";
import { getPlanFactProblems } from "@zoonk/ai/tasks/challenge/challenge-plan-paths";
import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type ChallengeVisual, type LessonVisual } from "@zoonk/ai/tasks/visuals/visual-schema";
import { drawWrittenVisual } from "../quality/_utils/drawn-visuals";
import { type DataTables } from "../quality/_utils/table-cells";
import { checkWrittenChallenge } from "./challenge-case-content";
import { type ChallengeVariant } from "./challenge-lesson-spec";

function toChallengeVisual(visual: LessonVisual | null): ChallengeVisual | null {
  return visual === null || visual.kind === "timeline" ? null : visual;
}

function drawPlannedVisual({
  entry,
  tables,
}: {
  entry: ChallengePlan["visuals"][number];
  tables: DataTables;
}) {
  const drawn = drawWrittenVisual({ tables, visual: entry.visual });
  const visual = toChallengeVisual(drawn.visual);

  return {
    entry: visual ? { ...entry, visual } : null,
    problems: drawn.problems.map((problem) => `Visual "${entry.id}": ${problem}`),
    table: drawn.table,
  };
}

/**
 * Draws the plan's charts from their tables before anything is scripted, so the script and the
 * finished case read the published values. A chart that can't be drawn is left out with its problems.
 */
export function drawChallengePlan({ plan, tables }: { plan: ChallengePlan; tables: DataTables }): {
  plan: BoundChallengePlan;
  problems: string[];
  tables: ConfirmedDataTable[];
} {
  const drawn = plan.visuals.map((entry) => drawPlannedVisual({ entry, tables }));

  return {
    plan: { ...plan, visuals: drawn.flatMap((item) => (item.entry ? [item.entry] : [])) },
    problems: drawn.flatMap((item) => item.problems),
    tables: drawn.flatMap((item) => (item.table ? [item.table] : [])),
  };
}

function getSkillProblems({ given, plan }: { given: number; plan: BoundChallengePlan }): string[] {
  const declared = new Set(plan.skills.map((skill) => skill.id));
  const trained = new Set(plan.decisions.flatMap((decision) => decision.skills));

  const count =
    plan.skills.length < given
      ? [
          `The plan trains ${plan.skills.length} of the ${given} skills it must: \`skills\` needs one entry for each skill in SKILLS, in the same order, each trained by a decision`,
        ]
      : [];

  const unknown = plan.decisions.flatMap((decision) =>
    decision.skills
      .filter((id) => !declared.has(id))
      .map((id) => `Decision "${decision.id}" trains skill "${id}", which \`skills\` doesn't list`),
  );

  const untrained = plan.skills
    .filter((skill) => !trained.has(skill.id))
    .map((skill) => `Skill "${skill.id}" is listed in \`skills\` but no decision trains it`);

  return [...count, ...unknown, ...untrained];
}

/**
 * A "What if" guess is answered by what its wait reveals, so every choice of a prediction waits as
 * long and makes the same facts known.
 */
function getPredictionPlanProblems(plan: BoundChallengePlan): string[] {
  return plan.decisions.flatMap(({ choices, id }) => {
    const reveals = new Set(
      choices.map(({ establishes, timePasses }) =>
        JSON.stringify([timePasses, establishes.toSorted()]),
      ),
    );

    const isSameReveal =
      reveals.size === 1 &&
      choices.every(({ establishes, timePasses }) => timePasses && establishes.length > 0);

    return isSameReveal
      ? []
      : [
          `Prediction "${id}": every choice needs the same \`timePasses\` and \`establishes\` the same facts, the answer the wait reveals, whatever the guess`,
        ];
  });
}

export function checkChallengePlan({
  language,
  plan,
  skills,
  tables,
  variant,
}: {
  language: string;
  plan: BoundChallengePlan;
  skills: readonly unknown[];
  tables: DataTables;
  variant: ChallengeVariant;
}): string[] {
  const { written } = assembleChallengeCase({ plan, script: draftEmptyScript(plan) });

  return [
    ...checkWrittenChallenge({ language, tables, variant, written }).problems,
    ...getSkillProblems({ given: skills.length, plan }),
    ...getPlanFactProblems(plan),
    ...(variant === "whatIf" ? getPredictionPlanProblems(plan) : []),
  ];
}
