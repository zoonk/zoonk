import "server-only";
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
import { type LessonGate } from "../lessons/_utils/checked-version";
import { toWrittenSpec } from "../lessons/_utils/instrument-screens";
import { withLessonSpec } from "../lessons/_utils/lesson-writing-inputs";
import { type ScreenProvenance } from "../lessons/_utils/save-lesson-content";
import { readFirstTwist, reopenSimulation } from "../simulations/written-simulation";
import { runLessonQualityGate } from "./lesson-quality-gate";

export type FailedInstrument = { index: number; problems: string[] };

type WrittenInstruments = Pick<
  Awaited<ReturnType<typeof writeLessonActivities>>,
  "data" | "explores" | "wayBacks"
>;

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
function linkedScreens({ index, spec }: { index: number; spec: LessonSpec }) {
  const { screens } = spec;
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
  gate,
  rewrite,
}: {
  base: WrittenLesson;
  candidate: WrittenLesson;
  gate: LessonGate;
  rewrite: boolean;
}): Promise<{ failed: FailedInstrument[]; lesson: WrittenLesson }> {
  const planned = gate.context.spec;
  const indexes = getInstrumentScreens(planned);
  const spec = toWrittenSpec({ lesson: candidate, spec: planned });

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
    const found = linkedScreens({ index, spec: planned }).flatMap((linked) => problems(linked));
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

/**
 * Writes the instruments `gate`'s plan names into `lesson` in one model call (or once more those in
 * `failed`, told why), proves each by the lesson's code checks and programs, and leaves each one
 * that fails as its screen in `base`, the reading lesson. `gate.context` is the whole plan's.
 */
export async function writeLessonInstruments({
  base,
  failed = [],
  gate,
  lesson,
  model,
}: {
  base: WrittenLesson;
  failed?: FailedInstrument[];
  gate: LessonGate;
  lesson: WrittenLesson;
  model?: string;
}): Promise<{ failed: FailedInstrument[]; lesson: WrittenLesson; writer: ScreenProvenance }> {
  const { spec } = gate.context;

  const indexes = (
    failed.length > 0 ? failed.map(({ index }) => index) : getInstrumentScreens(spec)
  ).filter((index) => !reopensSimulation({ index, spec }));

  const written = await writeLessonActivities({
    ...gate.context,
    analytics: gate.analytics,
    indexes,
    model,
    problems: failed
      .filter(({ index }) => indexes.includes(index))
      .flatMap(({ index, problems }) =>
        problems.map((problem) => ({ problem, screen: index, source: "check" as const })),
      ),
    screens: lesson.screens.map((screen) => ({ content: screen, kind: screen.kind })),
    serviceTier: gate.serviceTier,
  });

  const proved = await prove({
    base,
    candidate: swapIn({ lesson, spec, written }),
    gate,
    rewrite: failed.length > 0,
  });

  return { ...proved, writer: { ...written.provenance, sources: gate.sources } };
}
