import "server-only";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { type OfficialItem, formatOfficialItems } from "../_utils/lesson-curriculum";
import { getVerbForm } from "../_utils/verb-form";
import promptTemplate from "./plan-school-unit.prompt.md";
import { type SchoolTaskOptions, runSchoolTask } from "./run-school-task";
import { findUnitFlaws, joinSmallWords } from "./school-unit-checks";
import { type SchoolUnit, schoolUnitSchema } from "./school-unit-schema";

const CHAIN = ["openai/gpt-6.1-sol", "anthropic/claude-opus-5.6"] as const;

export type PlanSchoolUnitParams = SchoolTaskOptions & {
  grade: string;
  items: readonly OfficialItem[];
  subject: string;
};

async function draftUnit({
  flaws,
  params,
}: {
  flaws: readonly string[];
  params: PlanSchoolUnitParams;
}) {
  const { grade, items, subject, ...options } = params;

  const lines = [
    `SUBJECT: ${subject}`,
    `GRADE: ${grade}`,
    `VERB_FORM: ${getVerbForm(options.language)}`,
    formatOfficialItems(items),
    ...(flaws.length > 0 ? [`FLAWS:\n${flaws.map((flaw) => `- ${flaw}`).join("\n")}`] : []),
  ];

  const result = await runSchoolTask<SchoolUnit>({
    ...options,
    chain: CHAIN,
    schema: schoolUnitSchema,
    task: "plan-school-unit",
    template: promptTemplate,
    userPrompt: lines.join("\n\n"),
    variants: { redraft: flaws.length > 0 },
  });

  return { ...result, data: joinSmallWords({ items, unit: result.data }) };
}

/** A unit that loses a piece of the official text, twice, is refused instead of saved short. */
export async function planSchoolUnit(params: PlanSchoolUnitParams) {
  const findFlaws = ({ data }: Awaited<ReturnType<typeof draftUnit>>) =>
    findUnitFlaws({ items: params.items, unit: data });

  const result = await draftAgainWhenFlawed({
    countProblems: (draft) => findFlaws(draft).length,
    draft: (previous: Awaited<ReturnType<typeof draftUnit>> | null) =>
      draftUnit({ flaws: previous ? findFlaws(previous) : [], params }),
  });

  const flaws = findFlaws(result);

  if (flaws.length > 0) {
    throw new Error(`The unit leaves out part of the curriculum: ${flaws.join(" ")}`);
  }

  return result;
}
