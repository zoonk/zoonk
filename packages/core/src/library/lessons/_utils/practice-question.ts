import {
  type LessonScreen,
  type LessonSpec,
  asRetrievalCheck,
  estimateLessonMinutes,
  isPlannedActivity,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type ConvertedScreen } from "../../steps/written-screens";
import { type WrittenVersion } from "./checked-version";

function isQuestion(screen: LessonScreen) {
  return screen.kind === "check" || (screen.kind === "application" && !screen.activityTemplate);
}

export function withPracticeQuestion(spec: LessonSpec): LessonSpec {
  const missing = spec.screens
    .filter(isPlannedActivity)
    .flatMap((screen) => screen.skills)
    .filter(
      (skill) =>
        !spec.screens.some((screen) => isQuestion(screen) && screen.skills.includes(skill)),
    );

  if (missing.length === 0) {
    return spec;
  }

  const screens = [
    ...spec.screens,
    ...[...new Set(missing)].map((skill): LessonScreen => ({
      activityTemplate: null,
      brief: spec.skills[skill]?.description ?? spec.canDo,
      kind: "check",
      skills: [skill],
      visual: null,
      visualKind: "none",
    })),
  ];

  return {
    ...spec,
    estimatedMinutes: estimateLessonMinutes(screens.map((screen) => screen.kind)),
    screens,
  };
}

function shiftBasis(screen: WrittenScreen, removed: ReadonlySet<number>): WrittenScreen {
  if (!("basis" in screen) || !screen.basis) {
    return screen;
  }

  const { basis } = screen;
  const offset = [...removed].filter((index) => index < basis.screen - 1).length;
  return offset ? { ...screen, basis: { ...basis, screen: basis.screen - offset } } : screen;
}

export function keepQuestions({
  spec,
  version,
  removed,
}: {
  spec: LessonSpec;
  version: WrittenVersion;
  removed: ReadonlySet<number>;
}) {
  const keep = (_: unknown, index: number) => !removed.has(index);
  const retained = spec.screens.filter(keep);

  const application = retained.some((screen) => screen.kind === "application")
    ? -1
    : retained.findLastIndex((screen) => isQuestion(screen));

  const screens = retained.map((screen, index): LessonScreen =>
    index === application ? { ...screen, kind: "application" } : screen,
  );

  return {
    spec: {
      ...spec,
      estimatedMinutes: estimateLessonMinutes(screens.map((screen) => screen.kind)),
      screens,
    },
    version: {
      ...version,
      lesson: {
        ...version.lesson,
        screens: version.lesson.screens.filter(keep).map((screen) => shiftBasis(screen, removed)),
      },
      provenanceByScreen: version.provenanceByScreen.filter(keep),
    },
  };
}

export function playedSpec({
  spec,
  version,
  converted,
}: {
  spec: LessonSpec;
  version: WrittenVersion;
  converted: ConvertedScreen[];
}): LessonSpec {
  const screens = spec.screens.map((plan, index): LessonScreen => {
    const screen = version.lesson.screens[index];
    const step = converted[index];

    if (!plan.activityTemplate || !step?.ok) {
      return plan;
    }

    if (screen?.kind === "check" && isPlannedActivity(plan)) {
      return {
        ...asRetrievalCheck(plan),
        brief: screen.question,
        kind: plan.kind === "application" ? "application" : "check",
      };
    }

    if (screen?.kind === "explanation" && !("explore" in step.content)) {
      return {
        ...plan,
        activityTemplate: null,
        brief: screen.text,
        visual: null,
        visualKind: "none",
      };
    }

    return plan;
  });

  return screens.some((screen, index) => screen !== spec.screens[index])
    ? { ...spec, screens }
    : spec;
}
