import { type ClassInput } from "@zoonk/core/library/official-units/class-context";
import {
  type DraftedClass,
  isPlanFinding,
  stopsClass,
} from "@zoonk/core/library/official-units/class-draft";
import { listClassLooks } from "@zoonk/core/library/official-units/class-texts";
import {
  type PlanFinding,
  type TeachingPlan,
} from "@zoonk/core/library/official-units/school-unit-contract";
import { getWorkflowMetadata } from "workflow";
import { askModel } from "../_shared/ask-model";
import { drawLooks } from "../icons/draw-looks";
import { readClassIconsStep, toLookNeedsStep } from "../icons/steps/look-icon-steps";
import { type KeepAnswer, askEachTime } from "./keep-answer";
import {
  checkClassStep,
  readClassAsStudentStep,
  readClassAsTeacherStep,
  solveCheckStep,
  swapWordsStep,
  writePlanStep,
  writeQuestionsStep,
} from "./steps/school-class-steps";
import { writeUntilSound } from "./write-until-sound";

/** The input, whether its writer may answer hours later, how paid answers are kept, and its round, from 0. */
type Turn = { canWait: boolean; input: ClassInput; keep: KeepAnswer; round: number };

async function judge({
  draft,
  earlier,
  turn: { input, keep, round },
}: {
  draft: DraftedClass;
  earlier?: PlanFinding[];
  turn: Turn;
}) {
  const judged = { draft, earlier, input };

  const [teacher, ...others] = await Promise.all([
    keep(`teacher:${round}`, (at) => readClassAsTeacherStep(judged, at)),
    checkClassStep(judged),
    keep(`solver:${round}`, (at) => solveCheckStep(judged, at)),
    earlier ? [] : keep("student", (at) => readClassAsStudentStep(judged, at)),
  ]);

  const findings = [...teacher.findings, ...others.flat()];

  return {
    findings,
    proofs: teacher.proofs,
    swapped: await swapWordsStep({ draft, findings, input }),
  };
}

async function writeFirst({ canWait, input, keep }: Omit<Turn, "round">): Promise<DraftedClass> {
  const written = await keep("plan:0", (at) =>
    askModel({ ask: (call) => writePlanStep({ input }, { at, turn: call }), canWait }),
  );

  const asked = await keep("questions:0", (at) =>
    askModel({
      ask: (call) => writeQuestionsStep({ input, plan: written.plan }, { at, turn: call }),
      canWait,
    }),
  );

  return {
    atHome: written.atHome,
    models: [...new Set([written.model, asked.model])],
    plan: written.plan,
    questions: asked.questions,
  };
}

async function rewrite({
  draft,
  findings,
  turn: { canWait, input, keep, round },
}: {
  draft: DraftedClass;
  findings: readonly PlanFinding[];
  turn: Turn;
}): Promise<DraftedClass> {
  const ofPlan = findings.filter((finding) => isPlanFinding(finding));
  const ofQuestions = findings.filter((finding) => !isPlanFinding(finding));

  const written =
    ofPlan.length > 0
      ? await keep(`plan:${round}`, (at) =>
          askModel({
            ask: (call) =>
              writePlanStep(
                { findings: ofPlan, input, previous: { ...draft.plan, atHome: draft.atHome } },
                { at, turn: call },
              ),
            canWait,
          }),
        )
      : null;

  const plan = written?.plan ?? draft.plan;

  const asked =
    ofQuestions.length > 0
      ? await keep(`questions:${round}`, (at) =>
          askModel({
            ask: (call) =>
              writeQuestionsStep(
                { findings: ofQuestions, input, plan, previous: draft.questions },
                { at, turn: call },
              ),
            canWait,
          }),
        )
      : null;

  return {
    atHome: written?.atHome ?? draft.atHome,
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
}

/**
 * A class nobody would be left standing with. One that still can't be given is kept with its reasons and shown
 * to no one.
 */
export async function writeSchoolClass(
  input: ClassInput,
  { canWait = false, keep = askEachTime }: { canWait?: boolean; keep?: KeepAnswer } = {},
): Promise<TeachingPlan> {
  const { workflowRunId } = getWorkflowMetadata();

  const {
    draft,
    fixes,
    reading: { findings, proofs },
  } = await writeUntilSound({
    judge: ({ draft: judged, earlier, round }) =>
      judge({ draft: judged, earlier, turn: { canWait, input, keep, round } }),
    rewrite: ({ round, ...fix }) => rewrite({ ...fix, turn: { canWait, input, keep, round } }),
    stops: stopsClass,
    writeFirst: () => writeFirst({ canWait, input, keep }),
  });

  const { analytics, language, minutes, stage } = input.unit;
  const looks = [...new Set(listClassLooks(draft.questions))];

  await drawLooks({
    analytics: { contentScope: "shared", traceId: workflowRunId, ...analytics },
    needs: looks.length > 0 ? await toLookNeedsStep(looks) : [],
    runId: workflowRunId,
  });

  const isSentHome = !findings.some(({ piece, stops }) => piece === "home" && stops);

  return {
    atHome: isSentHome ? draft.atHome : null,
    check: draft.questions.check,
    codes: [input.code],
    findings,
    fixes,
    icons: looks.length > 0 ? await readClassIconsStep(looks) : [],
    language,
    minutes,
    models: draft.models,
    parts: input.parts,
    plan: draft.plan,
    proofs,
    sources: input.sourceNames,
    stage,
    status: findings.some((finding) => stopsClass(finding)) ? "stopped" : "ready",
    worksheet: draft.questions.worksheet,
  };
}
