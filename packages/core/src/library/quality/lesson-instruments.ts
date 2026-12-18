import "server-only";
import {
  type LessonScreen,
  type LessonSpec,
  SIMULATION_TEMPLATE,
  getInstrumentScreens,
  replaysSimulation,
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
import { readFirstTwist, readRuleSlot, reopenSimulation } from "../simulations/written-simulation";
import { runLessonQualityGate } from "./lesson-quality-gate";

export type FailedInstrument = { index: number; problems: string[] };

type WrittenInstruments = Pick<
  Awaited<ReturnType<typeof writeLessonActivities>>,
  "data" | "explores" | "wayBacks"
>;

/**
 * A screen that reopens a decision: its way back, or a situation over turns' twist check or the
 * learner's rule.
 */
function reopensDecision(screen: LessonScreen | undefined): boolean {
  return screen?.kind === "wayBack" || (screen !== undefined && replaysSimulation(screen));
}

/** A situation's way back, twist and rule are its decision's own situation on another screen. */
function reopensSimulation({ index, spec }: { index: number; spec: LessonSpec }): boolean {
  const screen = spec.screens[index];
  const decision = screen?.decision ?? null;

  return (
    reopensDecision(screen) &&
    decision !== null &&
    spec.screens[decision]?.activityTemplate === SIMULATION_TEMPLATE
  );
}

/** The twist check plays the situation's first twist; the rule screen fills its rule slot. */
function toReplay(
  decision: WrittenScreen | undefined,
  planned: LessonScreen,
): WrittenScreen | null {
  if (decision?.kind !== "activity" || decision.template !== SIMULATION_TEMPLATE) {
    return null;
  }

  if (planned.kind === "activity") {
    const slot = readRuleSlot(decision.content);
    const content = slot && reopenSimulation(decision.content, { kind: "rule", slot });
    return content ? { ...decision, content } : null;
  }

  const twist = readFirstTwist(decision.content);
  const content = twist && reopenSimulation(decision.content, { kind: "twist", twist });

  return content ? { ...decision, content } : null;
}

/**
 * Puts what the writer returned in its screens, and each screen that replays a situation (its twist
 * check, the learner's rule) as the decision's situation reopened on that screen.
 * @internal Its test runs a written lesson to the player's steps without a model call.
 */
export function placeInstruments({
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

    return planned &&
      replaysSimulation(planned) &&
      reopensSimulation({ index, spec }) &&
      decision !== null
      ? (toReplay(swapped[decision], planned) ?? screen)
      : screen;
  });

  return { ...lesson, screens };
}

function missingTemplate(planned: LessonScreen | undefined): string {
  return planned?.kind === "activity" && replaysSimulation(planned)
    ? "The situation has no rule slot for the learner's rule this screen asks for: give it one in `ruleSlots`."
    : "The writer didn't write this screen with its template.";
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
 * long sentence, like a fixed draft's, doesn't hold it back.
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
    allowActivityFallback: rewrite,
    context: withLessonSpec(gate.context, spec),
    lesson: candidate,
  });

  const problems = (index: number) => [
    ...(spec.screens[index]?.activityTemplate ? [] : [missingTemplate(planned.screens[index])]),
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
    candidate: placeInstruments({ lesson, spec, written }),
    gate,
    rewrite: failed.length > 0,
  });

  return { ...proved, writer: { ...written.provenance, sources: gate.sources } };
}
