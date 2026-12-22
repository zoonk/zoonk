import { answerKeyEvidence } from "@/lib/answer-key-evidence";
import { type CodeCheckResult, scoreWithCodeChecks } from "@/lib/code-checked-score";
import { type TaskCodeChecks, type TaskScorer } from "@/lib/types";
import {
  type LessonScreen,
  type LessonScreenKind,
  type LessonSpec,
  getDeepeningTitleProblem,
  getLessonSpecIssues,
  isPlannedActivity,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { getSecondTakeIssues } from "@zoonk/ai/tasks/lesson-spec/second-take-rules";
import { isJsonObject } from "@zoonk/utils/json";
import { type LessonSpecExpected } from "./visual-test-cases";

function isLessonSpec(value: unknown): value is LessonSpec {
  return (
    isJsonObject(value) &&
    typeof value.title === "string" &&
    typeof value.estimatedMinutes === "number" &&
    Array.isArray(value.skills) &&
    Array.isArray(value.screens) &&
    value.screens.every((screen) => isJsonObject(screen) && Array.isArray(screen.skills))
  );
}

function parseLessons(output: string): LessonSpec[] {
  try {
    const parsed: unknown = JSON.parse(output);
    const lessons = isJsonObject(parsed) ? parsed.lessons : null;

    return Array.isArray(lessons) ? lessons.filter((lesson) => isLessonSpec(lesson)) : [];
  } catch {
    return [];
  }
}

function showsPicture(screen: LessonScreen) {
  return Boolean(screen.visual?.trim()) || screen.activityTemplate === "labeledDiagram";
}

function getPictureProblem({
  expected,
  lessons,
}: {
  expected: LessonSpecExpected | undefined;
  lessons: LessonSpec[];
}): string | null {
  const pictures = lessons
    .flatMap((lesson) => lesson.screens)
    .filter((screen) => showsPicture(screen));

  if (expected?.pictures === "some" && pictures.length === 0) {
    return "No screen plans a picture, though the learner would have to imagine what the lesson shows.";
  }

  if (expected?.pictures === "none" && pictures.length > 0) {
    return `Plans ${pictures.length} picture(s) where the words alone are clear.`;
  }

  return null;
}

function getMapProblem({
  expected,
  lessons,
}: {
  expected: LessonSpecExpected | undefined;
  lessons: LessonSpec[];
}): string | null {
  const maps = lessons
    .flatMap((lesson) => lesson.screens)
    .filter((screen) => screen.visualKind === "map");

  if (expected?.maps === "some" && maps.length === 0) {
    return "No screen plans a map, though the lesson reads a value or class for each state or region.";
  }

  if (expected?.maps === "none" && maps.length > 0) {
    return `Plans ${maps.length} map(s) for data the app's maps don't show by state, country or region.`;
  }

  return null;
}

function getTemplateProblem({
  expected,
  lessons,
}: {
  expected: LessonSpecExpected | undefined;
  lessons: LessonSpec[];
}): string | null {
  const avoided = new Set(expected?.avoidTemplates);

  const planned = lessons
    .flatMap((lesson) => lesson.screens)
    .flatMap((screen) => (screen.activityTemplate ? [screen.activityTemplate] : []))
    .filter((template) => avoided.has(template));

  return planned.length > 0
    ? `Plans ${[...new Set(planned)].join(" and ")}, which would only decorate this skill.`
    : null;
}

function hasMissingTool(lesson: LessonSpec) {
  return lesson.practiceLosses?.some(({ action, limitation, reason, screen, skill, template }) => {
    const planned = lesson.screens[screen];

    return (
      reason === "missingTool" &&
      planned?.kind === "application" &&
      !planned.activityTemplate &&
      [skill, action, template, limitation].every(
        (value) => typeof value === "string" && value.trim().length > 0,
      )
    );
  });
}

function getPracticeTemplateProblem({
  lessons,
  templates,
}: {
  lessons: LessonSpec[];
  templates: readonly string[];
}): string | null {
  if (templates.length === 0) {
    if (lessons.some(({ screens }) => screens.some((screen) => isPlannedActivity(screen)))) {
      return "No tool lets the learner perform this skill.";
    }

    return lessons.every((lesson) => hasMissingTool(lesson))
      ? null
      : "A check replaced practice without recording the skill, action, nearest tool and limitation.";
  }

  const practiced = lessons.some((lesson) =>
    lesson.screens.some(
      (screen) =>
        screen.kind === "application" &&
        screen.skills.length > 0 &&
        screen.activityTemplate !== null &&
        templates.includes(screen.activityTemplate),
    ),
  );

  return practiced
    ? null
    : `No practice screen lets the learner do this skill with ${templates.join(" or ")}.`;
}

const QUESTION_KINDS: ReadonlySet<LessonScreenKind> = new Set([
  "activity",
  "application",
  "check",
  "guess",
]);

function getQuestionPictureProblem(lessons: LessonSpec[]): string | null {
  const shown = lessons
    .flatMap((lesson) => lesson.screens)
    .some((screen) => QUESTION_KINDS.has(screen.kind) && showsPicture(screen));

  return shown
    ? null
    : "No question shows a picture, so the learner never answers by looking at what the lesson teaches them to recognize.";
}

function lobeLabels(screen: LessonScreen) {
  if (screen.activityTemplate === "labeledDiagram") {
    return screen.brief;
  }

  const picture = screen.visual ?? "";
  const marked = /\b(?:highlighted|highlight|numbered|number|marked)\b/iu.test(picture);
  return marked ? `${picture} ${screen.brief}` : picture;
}

function getExplanationProblem({
  explanation,
  screens,
}: {
  explanation: NonNullable<LessonSpecExpected["explanation"]>;
  screens: LessonScreen[];
}): string | null {
  const explanations = screens.filter((screen) => screen.kind === "explanation");

  if (explanation === "brainLobes") {
    const labels = new Set(
      explanations.flatMap((screen) =>
        lobeLabels(screen)
          .toLowerCase()
          .split(/[^a-z]+/u),
      ),
    );

    const missing = ["frontal", "parietal", "temporal", "occipital"].filter(
      (name) => !labels.has(name),
    );

    return missing.length > 0
      ? `No explanation diagram identifies these lobes: ${missing.join(", ")}.`
      : null;
  }

  const models = explanations.filter(
    (screen) => showsPicture(screen) || screen.activityTemplate === "moleculeBuilder",
  );

  if (models.length === 0) {
    return "No explanation shows the atoms sharing electrons.";
  }

  const teachesWater = explanations.some(
    ({ brief }) => /água|H[₂2]O/iu.test(brief) && /ligaç|ligado|modelo|estrutura/iu.test(brief),
  );

  const showsWater = models.some(({ visual, brief }) =>
    /água|H[₂2]O|H\s*[-–—]\s*O\s*[-–—]\s*H|oxigênio.*hidrogênio|hidrogênio.*oxigênio/iu.test(
      visual ?? brief,
    ),
  );

  return teachesWater && !showsWater
    ? "No explanation shows the model of water whose bonds it describes."
    : null;
}

function getDisplayProblem({
  display,
  screens,
}: {
  display: NonNullable<LessonSpecExpected["display"]>;
  screens: LessonScreen[];
}) {
  const shown = screens.some(
    ({ visualKind, activityTemplate, brief }) =>
      display.includes(visualKind) ||
      (display.includes("timeline") && activityTemplate === "timeline") ||
      (display.includes("annualBalance") &&
        activityTemplate === "formulaModel" &&
        /\banos?\b/iu.test(brief) &&
        /saldo|montante/iu.test(brief)),
  );

  return shown
    ? null
    : `No screen plans the required ${display.map((kind) => (kind === "annualBalance" ? "yearly balance plot" : kind)).join(" or ")}.`;
}

function checkExpected({
  expected,
  lessons,
}: {
  expected: LessonSpecExpected | undefined;
  lessons: LessonSpec[];
}): { count: number; problems: string[] } {
  const screens = lessons.flatMap((lesson) => lesson.screens);
  const { display, explanation } = expected ?? {};

  const results = [
    display && getDisplayProblem({ display, screens }),
    explanation && getExplanationProblem({ explanation, screens }),
    expected?.pictures === "some" || expected?.pictures === "none"
      ? getPictureProblem({ expected, lessons })
      : undefined,
    expected?.maps ? getMapProblem({ expected, lessons }) : undefined,
    (expected?.avoidTemplates?.length ?? 0) > 0
      ? getTemplateProblem({ expected, lessons })
      : undefined,
    expected?.practiceTemplates
      ? getPracticeTemplateProblem({ lessons, templates: expected.practiceTemplates })
      : undefined,
    expected?.questionPicture ? getQuestionPictureProblem(lessons) : undefined,
  ].filter((result) => result !== undefined);

  return { count: results.length, problems: results.filter((result) => result !== null) };
}

function checkLessonSpecs({
  expected,
  output,
}: {
  expected: LessonSpecExpected | undefined;
  output: string;
}): CodeCheckResult {
  const lessons = parseLessons(output);

  const { anchorTitle, secondTake } = expected ?? {};
  const blockingProblems = lessons.length === 0 ? ["The output has no valid lesson specs."] : [];

  if (anchorTitle) {
    blockingProblems.push(
      ...lessons.flatMap(({ title }) => getDeepeningTitleProblem({ anchorTitle, title }) ?? []),
    );
  }

  const results = lessons.map((lesson, index) => ({
    lesson,
    problems: [
      ...getLessonSpecIssues(lesson),
      ...(secondTake ? getSecondTakeIssues({ secondTake, spec: lesson }) : []),
    ].map((issue) => `Lesson ${index + 1} ("${lesson.title}"): ${issue.detail}`),
  }));

  const passing = results.filter((result) => result.problems.length === 0);
  const expectedChecks = checkExpected({ expected, lessons });

  return {
    blockingProblems,
    criteria: [
      ...(passing.length === lessons.length && lessons.length > 0 ? [] : ["screenPlan"]),
      ...(expectedChecks.problems.length > 0 ? ["activitiesAndVisuals"] : []),
    ],
    judgedOutput: JSON.stringify({ lessons: passing.map((result) => result.lesson) }, null, 2),
    ...answerKeyEvidence((label) => ({
      lessons: lessons.map((lesson, lessonIndex) => ({
        ...lesson,
        screens: lesson.screens.map((screen, screenIndex) =>
          QUESTION_KINDS.has(screen.kind)
            ? label(screen, `lessons[${lessonIndex}].screens[${screenIndex}]`)
            : screen,
        ),
      })),
    })),
    passed:
      passing.length === 0
        ? 0
        : passing.length + expectedChecks.count - expectedChecks.problems.length,
    problems:
      lessons.length === 0
        ? ["The output has no valid lesson specs."]
        : [...results.flatMap((result) => result.problems), ...expectedChecks.problems],
    total: Math.max(lessons.length, 1) + expectedChecks.count,
  };
}

export const checkLessonSpecOutput: TaskCodeChecks<LessonSpecExpected> = ({ output, testCase }) =>
  checkLessonSpecs({ expected: testCase.expected, output });

export const scoreLessonSpec: TaskScorer<LessonSpecExpected> = async ({
  criteria,
  output,
  testCase,
}) => {
  const checks = await checkLessonSpecOutput({ output, testCase });
  const result = await scoreWithCodeChecks({ check: () => checks, criteria, output, testCase });

  if (
    testCase.expected?.pictures &&
    checks.criteria?.includes("activitiesAndVisuals") &&
    result.score !== null
  ) {
    return { ...result, score: Math.min(6, result.score) };
  }

  return result;
};
