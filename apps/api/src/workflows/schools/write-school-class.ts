import { type ClassInput } from "@zoonk/core/schools/content/class-context";
import { type DraftedClass, isPlanFinding } from "@zoonk/core/schools/content/class-draft";
import {
  type PlanFinding,
  type TaughtProof,
  type TeachingPlan,
} from "@zoonk/core/schools/content/school-unit-contract";
import { repeatUntil } from "../_shared/repeat-until";
import {
  checkClassStep,
  readClassAsStudentStep,
  readClassAsTeacherStep,
  solveCheckStep,
  writePlanStep,
  writeQuestionsStep,
} from "./steps/school-class-steps";

/** The first draft, and two fixes at most: what two don't clear, a third rarely does. */
const MAX_DRAFTS = 3;

type Round = { draft: DraftedClass; findings: PlanFinding[]; fixes: number; proofs: TaughtProof[] };

async function judge(judged: {
  draft: DraftedClass;
  earlier?: PlanFinding[];
  input: ClassInput;
}): Promise<Pick<Round, "findings" | "proofs">> {
  const [teacher, ...others] = await Promise.all([
    readClassAsTeacherStep(judged),
    checkClassStep(judged),
    solveCheckStep(judged),
    judged.earlier ? [] : readClassAsStudentStep(judged),
  ]);

  return { findings: [...teacher.findings, ...others.flat()], proofs: teacher.proofs };
}

async function writeFirst(input: ClassInput): Promise<Round> {
  const written = await writePlanStep({ input });
  const asked = await writeQuestionsStep({ input, plan: written.plan });

  const draft = {
    models: [...new Set([written.model, asked.model])],
    plan: written.plan,
    questions: asked.questions,
  };

  return { draft, fixes: 0, ...(await judge({ draft, input })) };
}

async function fix({ input, previous }: { input: ClassInput; previous: Round }): Promise<Round> {
  const { draft, findings } = previous;
  const ofPlan = findings.filter((finding) => isPlanFinding(finding));
  const ofQuestions = findings.filter((finding) => !isPlanFinding(finding));

  const written =
    ofPlan.length > 0
      ? await writePlanStep({ findings: ofPlan, input, previous: draft.plan })
      : null;

  const plan = written?.plan ?? draft.plan;

  const asked =
    ofQuestions.length > 0
      ? await writeQuestionsStep({ findings: ofQuestions, input, plan, previous: draft.questions })
      : null;

  const fixed = {
    models: [
      ...new Set([
        ...draft.models,
        ...(written ? [written.model] : []),
        ...(asked ? [asked.model] : []),
      ]),
    ],
    plan,
    questions: asked?.questions ?? draft.questions,
  };

  return {
    draft: fixed,
    fixes: previous.fixes + 1,
    ...(await judge({ draft: fixed, earlier: findings, input })),
  };
}

/**
 * A class nobody would be left standing with. The first draft's every finding is fixed; after that,
 * only what would stop a teacher sends it back, since readers always find one more thing to like
 * better. One that still can't be given is kept with its reasons and shown to no one.
 */
export async function writeSchoolClass(input: ClassInput): Promise<TeachingPlan> {
  const stops = ({ findings }: Round) => findings.some((finding) => finding.stops);

  const { draft, findings, fixes, proofs } = await repeatUntil<Round>({
    done: (round) => (round.fixes === 0 ? round.findings.length === 0 : !stops(round)),
    run: (previous) => (previous ? fix({ input, previous }) : writeFirst(input)),
    times: MAX_DRAFTS,
  });

  const { language, minutes, stage } = input.unit;

  return {
    check: draft.questions.check,
    codes: [input.code],
    findings,
    fixes,
    language,
    minutes,
    models: draft.models,
    parts: input.parts,
    plan: draft.plan,
    proofs,
    sources: input.sourceNames,
    stage,
    status: findings.some((finding) => finding.stops) ? "stopped" : "ready",
    worksheet: draft.questions.worksheet,
  };
}
