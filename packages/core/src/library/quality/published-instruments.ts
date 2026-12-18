import "server-only";
import { isDeepStrictEqual } from "node:util";
import {
  type LessonScreen,
  type LessonSpec,
  SIMULATION_TEMPLATE,
  getInstrumentScreens,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { writeLessonActivities } from "@zoonk/ai/tasks/lesson-writer/lesson-activities";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type LessonGate, readLessonSources } from "../lessons/_utils/checked-version";
import { toWrittenSpec } from "../lessons/_utils/instrument-screens";
import {
  type LessonWritingInputs,
  toWritingContext,
  withLessonSpec,
} from "../lessons/_utils/lesson-writing-inputs";
import { type ScreenProvenance } from "../lessons/_utils/save-lesson-content";
import { type LessonCheckPlan } from "../lessons/write-lesson-content";
import { readFirstTwist, reopenSimulation } from "../simulations/written-simulation";
import {
  BACKGROUND_TIER,
  type CheckContext,
  type PublishedDraftState,
  loadCheck,
  loadVersionSteps,
  toProvenance,
} from "./_utils/published-versions";
import { runLessonQualityGate } from "./lesson-quality-gate";
import { type PublishedDraftOutcome } from "./published-lesson-check";

type InstrumentPlan = Pick<
  LessonCheckPlan,
  "lesson" | "repairBase" | "review" | "version" | "writerModel"
>;

type FailedInstrument = { index: number; problems: string[] };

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

type WrittenInstruments = Pick<
  Awaited<ReturnType<typeof writeLessonActivities>>,
  "data" | "explores" | "wayBacks"
>;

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

/** A screen that reopens a decision: its way back, or the twist check of a situation over turns. */
function reopensDecision(screen: LessonScreen | undefined): boolean {
  return (
    screen?.kind === "wayBack" ||
    (screen?.kind === "check" && screen.activityTemplate === SIMULATION_TEMPLATE)
  );
}

/** A situation's way back and twist are its decision's own situation on another screen. */
function reopensSimulation({ index, spec }: { index: number; spec: LessonSpec }): boolean {
  const screen = spec.screens[index];
  const decision = screen?.decision ?? null;

  return (
    reopensDecision(screen) &&
    decision !== null &&
    spec.screens[decision]?.activityTemplate === SIMULATION_TEMPLATE
  );
}

function toTwist(decision: WrittenScreen | undefined): WrittenScreen | null {
  if (decision?.kind !== "activity" || decision.template !== SIMULATION_TEMPLATE) {
    return null;
  }

  const twist = readFirstTwist(decision.content);
  const content = twist && reopenSimulation(decision.content, { kind: "twist", twist });

  return content ? { ...decision, content } : null;
}

function swapIn({
  lesson,
  spec,
  written,
}: {
  lesson: WrittenLesson;
  spec: LessonSpec;
  written: WrittenInstruments;
}): WrittenLesson {
  const activities = new Map(written.data.map(({ index, screen }) => [index, screen]));
  const explores = new Map(written.explores.map(({ explore, index }) => [index, explore]));
  const wayBacks = new Map(written.wayBacks.map(({ index, instruction }) => [index, instruction]));

  const swapped = lesson.screens.map((screen, index): WrittenScreen => {
    const activity = activities.get(index);
    const explore = explores.get(index);
    const instruction = wayBacks.get(index);

    if (activity) {
      return activity;
    }

    if (explore && screen.kind === "explanation") {
      return { ...screen, explore, image: null, visual: null };
    }

    return instruction === undefined ? screen : { instruction, kind: "wayBack" };
  });

  const screens = swapped.map((screen, index) => {
    const planned = spec.screens[index];
    const decision = planned?.decision ?? null;

    return planned?.kind === "check" && reopensSimulation({ index, spec }) && decision !== null
      ? (toTwist(swapped[decision]) ?? screen)
      : screen;
  });

  return { ...lesson, screens };
}

/** A decision and the screens that reopen it stand or fall together. */
function linkedScreens({ index, inputs }: { index: number; inputs: LessonWritingInputs }) {
  const { screens } = inputs.spec;
  const planned = screens[index];
  const decision = reopensDecision(planned) ? (planned?.decision ?? null) : index;

  return screens.flatMap((screen, position) =>
    position === decision || (reopensDecision(screen) && screen.decision === decision)
      ? [position]
      : [],
  );
}

/**
 * Every instrument the candidate carries goes through the lesson's code checks and its programs;
 * one with a blocking problem, or one the writer left out, stays its reading screen. A rewrite's
 * long sentence, like a fixed draft's, no longer holds it back.
 */
async function prove({
  base,
  candidate,
  loaded,
  rewrite,
}: {
  base: WrittenLesson;
  candidate: WrittenLesson;
  loaded: Loaded;
  rewrite: boolean;
}): Promise<{ failed: FailedInstrument[]; lesson: WrittenLesson }> {
  const { gate, inputs } = loaded;
  const indexes = getInstrumentScreens(inputs.spec);
  const spec = toWrittenSpec({ lesson: candidate, spec: inputs.spec });

  const checked = await runLessonQualityGate({
    ...gate,
    allowActivityFallback: rewrite,
    context: withLessonSpec(gate.context, spec),
    lesson: candidate,
    review: false,
  });

  const problems = (index: number) => [
    ...(spec.screens[index]?.activityTemplate
      ? []
      : ["The writer didn't write this screen with its template."]),
    ...checked.blocking.filter((problem) => problem.screen === index).map(({ problem }) => problem),
  ];

  const failed = indexes.flatMap((index) => {
    const found = linkedScreens({ index, inputs }).flatMap((linked) => problems(linked));
    return found.length > 0 ? [{ index, problems: found }] : [];
  });

  const failing = new Set(failed.map(({ index }) => index));

  const lesson = {
    ...candidate,
    screens: candidate.screens.map((screen, index) =>
      failing.has(index) ? (base.screens[index] ?? screen) : screen,
    ),
  };

  return { failed, lesson };
}

async function writeAndProve({
  failed = [],
  lesson,
  loaded,
  model,
  plan,
}: {
  failed?: FailedInstrument[];
  lesson: WrittenLesson;
  loaded: Loaded;
  model?: string;
  plan: InstrumentPlan;
}) {
  const { gate, inputs } = loaded;

  const indexes = (
    failed.length > 0 ? failed.map(({ index }) => index) : getInstrumentScreens(inputs.spec)
  ).filter((index) => !reopensSimulation({ index, spec: inputs.spec }));

  const written = await writeLessonActivities({
    ...toWritingContext(inputs),
    analytics: gate.analytics,
    indexes,
    model,
    problems: failed
      .filter(({ index }) => indexes.includes(index))
      .flatMap(({ index, problems }) =>
        problems.map((problem) => ({ problem, screen: index, source: "check" as const })),
      ),
    screens: lesson.screens.map((screen) => ({ content: screen, kind: screen.kind })),
    serviceTier: BACKGROUND_TIER,
  });

  const proved = await prove({
    base: plan.lesson,
    candidate: swapIn({ lesson, spec: inputs.spec, written }),
    loaded,
    rewrite: failed.length > 0,
  });

  return { ...proved, writer: { ...written.provenance, sources: readLessonSources(inputs) } };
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

  const proved = await writeAndProve({ lesson: plan.lesson, loaded, plan });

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

  const proved = await writeAndProve({
    failed: stage.failed,
    lesson: stage.lesson,
    loaded,
    model: stage.writer.model,
    plan: stage.plan,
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
