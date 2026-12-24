import { type ClassInput } from "@zoonk/core/library/official-units/class-context";
import {
  type DraftedClass,
  isPlanFinding,
  stopsClass,
} from "@zoonk/core/library/official-units/class-draft";
import { listClassLooks } from "@zoonk/core/library/official-units/class-texts";
import {
  type PlanFinding,
  type TaughtProof,
  type TeachingPlan,
} from "@zoonk/core/library/official-units/school-unit-contract";
import { type SwappedClass } from "@zoonk/core/library/official-units/swap-words";
import { getWorkflowMetadata } from "workflow";
import { askModel } from "../_shared/ask-model";
import { repeatUntil } from "../_shared/repeat-until";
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

/** What two rewrites don't clear, a third rarely does. */
const MAX_REWRITES = 2;
/** Swapping words costs one more reading, so it gets a few more turns than writing again. */
const MAX_ROUNDS = 5;

type Round = {
  draft: DraftedClass;
  findings: PlanFinding[];
  fixes: number;
  proofs: TaughtProof[];
  rewrites: number;
  /** The same draft with its readers' own words in it, and what they leave for the writer. */
  swapped: SwappedClass;
};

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
}): Promise<Pick<Round, "findings" | "proofs" | "swapped">> {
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

async function writeFirst(turn: Turn): Promise<Round> {
  const { canWait, input, keep } = turn;

  const written = await keep("plan:0", (at) =>
    askModel({ ask: (call) => writePlanStep({ input }, { at, turn: call }), canWait }),
  );

  const asked = await keep("questions:0", (at) =>
    askModel({
      ask: (call) => writeQuestionsStep({ input, plan: written.plan }, { at, turn: call }),
      canWait,
    }),
  );

  const draft = {
    atHome: written.atHome,
    models: [...new Set([written.model, asked.model])],
    plan: written.plan,
    questions: asked.questions,
  };

  return { draft, fixes: 0, rewrites: 0, ...(await judge({ draft, turn })) };
}

const hasStop = (findings: readonly PlanFinding[]) =>
  findings.some((finding) => stopsClass(finding));

/** On the first draft everything found is worth writing again for; after it, only what stops it. */
function needsRewrite({ fixes, left }: { fixes: number; left: readonly PlanFinding[] }): boolean {
  return fixes === 0 ? left.length > 0 : hasStop(left);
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

async function fix({ previous, turn }: { previous: Round; turn: Turn }): Promise<Round> {
  const {
    findings,
    fixes,
    swapped: { draft: swapped, left },
  } = previous;

  const rewrites = needsRewrite({ fixes, left });

  const draft = rewrites ? await rewrite({ draft: swapped, findings: left, turn }) : swapped;

  return {
    draft,
    fixes: fixes + 1,
    rewrites: previous.rewrites + (rewrites ? 1 : 0),
    ...(await judge({ draft, earlier: findings, turn })),
  };
}

/** Whether another turn could still help: a class at its last rewrite only takes swapped words. */
function isDone({ findings, fixes, rewrites, swapped }: Round): boolean {
  if (fixes === 0) {
    return findings.length === 0;
  }

  return !hasStop(findings) || (rewrites === MAX_REWRITES && hasStop(swapped.left));
}

/**
 * A class nobody would be left standing with. Words a reader gave are put in as they are, and only a
 * problem in the idea is written again. After the first draft, only what would stop a teacher sends
 * it back, since readers always find one more thing to like better. One that still can't be given is
 * kept with its reasons and shown to no one.
 */
export async function writeSchoolClass(
  input: ClassInput,
  { canWait = false, keep = askEachTime }: { canWait?: boolean; keep?: KeepAnswer } = {},
): Promise<TeachingPlan> {
  const { workflowRunId } = getWorkflowMetadata();

  const { draft, findings, fixes, proofs } = await repeatUntil<Round>({
    done: isDone,
    run: (previous) =>
      previous
        ? fix({ previous, turn: { canWait, input, keep, round: previous.fixes + 1 } })
        : writeFirst({ canWait, input, keep, round: 0 }),
    times: MAX_ROUNDS,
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
    status: hasStop(findings) ? "stopped" : "ready",
    worksheet: draft.questions.worksheet,
  };
}
