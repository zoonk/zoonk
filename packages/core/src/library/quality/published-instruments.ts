import "server-only";
import { isDeepStrictEqual } from "node:util";
import { getInstrumentScreens } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type LessonGate } from "../lessons/_utils/checked-version";
import { toWrittenSpec } from "../lessons/_utils/instrument-screens";
import {
  type LessonWritingInputs,
  toWritingContext,
  withLessonSpec,
} from "../lessons/_utils/lesson-writing-inputs";
import { type ScreenProvenance } from "../lessons/_utils/save-lesson-content";
import { type LessonCheckPlan } from "../lessons/write-lesson-content";
import {
  type CheckContext,
  type PublishedDraftState,
  loadCheck,
  loadVersionSteps,
  toProvenance,
} from "./_utils/published-versions";
import { type FailedInstrument, writeLessonInstruments } from "./lesson-instruments";
import { runLessonQualityGate } from "./lesson-quality-gate";
import { type PublishedDraftOutcome } from "./published-lesson-check";

type InstrumentPlan = Pick<
  LessonCheckPlan,
  "lesson" | "repairBase" | "review" | "version" | "writerModel"
>;

export type InstrumentsStage = {
  context: CheckContext;
  plan: InstrumentPlan;
  /** The published lesson with every instrument that passed its proofs in place. */
  lesson: WrittenLesson;
  failed: FailedInstrument[];
  rewritten: boolean;
  writer: ScreenProvenance;
};

export type InstrumentsOutcome =
  | { status: "none" | "replaced" }
  | ({ status: "written" } & InstrumentsStage);

type Loaded = { gate: LessonGate; inputs: LessonWritingInputs; repairBase: string };

/** The background check's gate, reading the whole plan with every template it names. */
function toInstrumentGate({ gate, inputs }: Loaded): LessonGate {
  return { ...gate, context: toWritingContext(inputs) };
}

async function loadInstruments({
  context,
  plan,
}: {
  context: CheckContext;
  plan: InstrumentPlan;
}): Promise<Loaded | null> {
  const loaded = await loadCheck({ context, version: plan.version, writerModel: plan.writerModel });

  return !loaded || (typeof plan.repairBase === "string" && loaded.repairBase !== plan.repairBase)
    ? null
    : loaded;
}

/**
 * Internal workflow bridge. The reading lesson published without the screens a template runs, so no
 * learner waited on them; this writes them into the published version in one model call and keeps
 * each one its proofs pass.
 */
export async function writePublishedInstruments({
  plan,
  ...context
}: CheckContext & { plan: InstrumentPlan }): Promise<InstrumentsOutcome> {
  const loaded = await loadInstruments({ context, plan });

  if (!loaded) {
    return { status: "replaced" };
  }

  if (getInstrumentScreens(loaded.inputs.spec).length === 0) {
    return { status: "none" };
  }

  const proved = await writeLessonInstruments({
    base: plan.lesson,
    gate: toInstrumentGate(loaded),
    lesson: plan.lesson,
  });

  return { ...proved, context, plan, rewritten: false, status: "written" };
}

/** Internal workflow bridge: one more try at the instruments whose proofs failed, told why. */
export async function rewritePublishedInstruments(
  stage: InstrumentsStage,
): Promise<InstrumentsOutcome> {
  const loaded = await loadInstruments(stage);

  if (!loaded) {
    return { status: "replaced" };
  }

  const proved = await writeLessonInstruments({
    base: stage.plan.lesson,
    failed: stage.failed,
    gate: toInstrumentGate(loaded),
    lesson: stage.lesson,
    model: stage.writer.model,
  });

  return { ...stage, ...proved, rewritten: true, status: "written" };
}

/**
 * Internal workflow bridge: the version with the instruments that passed, for the background review
 * to read as a whole, or straight to staging for a lesson nobody reviews. Nothing changes when none
 * passed.
 */
export async function draftPublishedInstruments(
  stage: InstrumentsStage,
): Promise<PublishedDraftOutcome> {
  const { context, lesson, plan } = stage;

  if (isDeepStrictEqual(lesson, plan.lesson)) {
    return { status: "passed" };
  }

  const loaded = await loadInstruments(stage);

  if (!loaded) {
    return { status: "replaced" };
  }

  const previous = await loadVersionSteps({ lessonId: context.lessonId, version: plan.version });
  const spec = toWrittenSpec({ lesson, spec: loaded.inputs.spec });
  const gate = { ...loaded.gate, context: withLessonSpec(loaded.gate.context, spec) };

  const provenanceByScreen = lesson.screens.map((screen, index) => {
    const step = previous[index];

    return isDeepStrictEqual(screen, plan.lesson.screens[index]) && step
      ? toProvenance(step)
      : stage.writer;
  });

  const state: PublishedDraftState = {
    codeChecked: true,
    context,
    gate,
    inputs: loaded.inputs,
    live: false,
    repairBase: loaded.repairBase,
    replaces: plan.version,
    version: { lesson, provenanceByScreen },
    writerRunId: stage.writer.runId,
  };

  if (plan.review) {
    return { state, status: "drafted" };
  }

  const checked = await runLessonQualityGate({ ...gate, lesson, review: false });

  return {
    checked: { screens: checked.screens, status: "passed", version: state.version },
    state,
    status: "checked",
  };
}
