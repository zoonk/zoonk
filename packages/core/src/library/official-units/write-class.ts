import "server-only";
import {
  type ClassQuestions,
  type SchoolClass,
  type WrittenClass,
} from "@zoonk/ai/tasks/schools/school-class-schema";
import { writeClassQuestions } from "@zoonk/ai/tasks/schools/write-class-questions";
import { writeSchoolClass } from "@zoonk/ai/tasks/schools/write-school-class";
import { type ClassInput, toClassContext } from "./class-context";
import { type PlanFinding } from "./school-unit-contract";

function toProblems(findings: readonly PlanFinding[]): string[] {
  return findings.map(({ piece, problem }) => `${piece}: ${problem}`);
}

/** Internal workflow bridge; one model call. */
export async function writePlan({
  findings = [],
  input,
  previous,
}: {
  findings?: readonly PlanFinding[];
  input: ClassInput;
  previous?: WrittenClass;
}): Promise<{ atHome: WrittenClass["atHome"]; model: string; plan: SchoolClass }> {
  const { data, provenance } = await writeSchoolClass({
    ...toClassContext(input),
    fix: previous && { draft: previous, problems: toProblems(findings) },
  });

  const { atHome, ...plan } = data;
  return { atHome, model: provenance.model, plan };
}

/** Internal workflow bridge; one model call. */
export async function writeQuestions({
  findings = [],
  input,
  plan,
  previous,
}: {
  findings?: readonly PlanFinding[];
  input: ClassInput;
  plan: SchoolClass;
  previous?: ClassQuestions;
}): Promise<{ model: string; questions: ClassQuestions }> {
  const { data, provenance } = await writeClassQuestions({
    ...toClassContext(input),
    fix: previous && { draft: previous, problems: toProblems(findings) },
    plan,
  });

  return { model: provenance.model, questions: data };
}
