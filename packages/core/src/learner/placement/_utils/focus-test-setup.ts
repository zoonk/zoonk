import "server-only";
import { createHash } from "node:crypto";
import { type Goal } from "@zoonk/db";
import { type ExamAreaColor, getExamAreaColor } from "../../../exams/exam-area-colors";
import { toListeningExam } from "../../../exams/listening/listening-exam";
import { getListeningSkillIds } from "../../../exams/listening/listening-skills";
import { readMockStructure } from "../../../exams/mocks/_utils/read-mock-structure";
import { findExamQuestions } from "../../../exams/mocks/mock-structure";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { getExamChoiceFormats } from "../../../library/exams/exam-choice-format";
import { readNoticeFormats } from "../../../library/exams/notice-formats";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
} from "../../../library/exams/words/learner-exam";
import { type PlanGraph, type PlanSettings } from "../../../plans/path/plan-state";
import { type GoalSkillNode } from "../../_utils/goal-skill-graph";
import { type TestProgress, getAreaOrder, getTestProgress } from "../focus-test-progress";
import { type FocusTestRecord, isFocusTestStarted, readFocusTestRecord } from "../focus-test-state";
import { type TestSubject, listTestSubjects, mapSkillAreas } from "../focus-test-subjects";
import { getKnownSubjects, getOwnLevel } from "../placement-contract";
import { isOwnMaterialTest } from "../placement-material";
import { getPlacementQuickFormat } from "../placement-quick-format";
import { type PlacementAnswerRow, countPlacementAnswers } from "./placement-answers";
import { type TestSkillAnswers } from "./placement-evidence";

type TestGoal = Goal & { examBlueprint: LearnerExamBlueprint | null };

export type TestSetup = {
  areaOf: ReadonlyMap<string, string>;
  colorFor: ExamAreaColor;
  goal: TestGoal;
  inputsKey: string;
  /** How many questions the exam's own paper asks; null when nothing says. */
  paperQuestions: number | null;
  plan: { focusAreas: string[]; id: string };
  record: FocusTestRecord | null;
  subjects: TestSubject[];
};

type SummaryInputs = { goal: TestGoal; graph: PlanGraph; settings: PlanSettings };

function listGoalSubjects({
  colorFor,
  goal,
  graph,
  settings,
  structure,
}: SummaryInputs & { colorFor?: ExamAreaColor; structure: ExamStructure | null }): TestSubject[] {
  return listTestSubjects({
    colorFor,
    graph,
    listeningSkillIds: getListeningSkillIds({ exam: toListeningExam(goal), graph }),
    settings,
    structure,
  });
}

/**
 * What the placement engine counts a Focus test summary from besides the answers and questions, as
 * one comparable key: what `loadGoalExam` and the question filter derive from the goal, notice and plan.
 */
export function summaryInputsKey({ goal, graph, settings }: SummaryInputs): string {
  const blueprint = goal.examBlueprint;
  const structure = blueprint ? readLearnerExamContent(blueprint).structure : null;

  const inputs = {
    areas: [...mapSkillAreas(graph)].toSorted(([first], [second]) => first.localeCompare(second)),
    choices: [
      ...new Set(
        getExamChoiceFormats(structure).map(({ kind, options }) =>
          JSON.stringify({ kind, options }),
        ),
      ),
    ].toSorted(),
    examBlueprintId: goal.examBlueprintId,
    focusAreas: settings.focusAreas,
    knownAreas: [...new Set(getKnownSubjects(goal))].toSorted(),
    level: getOwnLevel({ goal }),
    ownMaterial: isOwnMaterialTest(blueprint),
    quickFormat: getPlacementQuickFormat(structure ?? readNoticeFormats(goal.details)),
    subjects: listGoalSubjects({ goal, graph, settings, structure }).map(
      ({ colorKey: _colorKey, ...subject }) => subject,
    ),
  };

  return createHash("sha256").update(JSON.stringify(inputs)).digest("hex");
}

function getPaperQuestions({ goal, settings }: Pick<SummaryInputs, "goal" | "settings">) {
  const blueprint = goal.examBlueprint;

  return blueprint
    ? (findExamQuestions({
        noticeQuestions: null,
        structure: readMockStructure({ blueprint, picks: settings }),
      })?.questions ?? null)
    : null;
}

/** Only an exam goal's placement is a Focus test. */
export function toTestSetup({
  goal,
  graph,
  plan,
  settings,
  structure,
}: {
  goal: TestGoal;
  graph: PlanGraph;
  plan: { id: string };
  settings: PlanSettings;
  structure: ExamStructure | null;
}): TestSetup | null {
  if (goal.kind !== "exam") {
    return null;
  }

  const colorFor = getExamAreaColor({ graph, structure });

  return {
    areaOf: mapSkillAreas(graph),
    colorFor,
    goal,
    inputsKey: summaryInputsKey({ goal, graph, settings }),
    paperQuestions: getPaperQuestions({ goal, settings }),
    plan: { focusAreas: settings.focusAreas, id: plan.id },
    record: readFocusTestRecord(goal),
    subjects: listGoalSubjects({ colorFor, goal, graph, settings, structure }),
  };
}

/** When the test started, which is when a learner who passed placement by had its questions owed. */
function getTestStart(setup: TestSetup | null): Date | null {
  if (setup && !setup.record) {
    // As its first saved record will say (`startRecord`).
    return isFocusTestStarted(setup.goal) ? setup.goal.createdAt : null;
  }

  const startedAt = setup?.record?.startedAt;
  return startedAt ? new Date(startedAt) : null;
}

/** When the questions the open test still waits for were owed. */
export function getQuestionsOwedAt(setup: TestSetup | null): Date | null {
  const startedAt = setup?.record?.sitting?.startedAt;
  return startedAt ? new Date(startedAt) : getTestStart(setup);
}

export type TestTurn = {
  /** The plan areas the test asks now, in order. */
  areaOrder: string[];
  progress: TestProgress;
  setup: TestSetup;
  /** The plan's skills, each under its plan area, which is how the test walks them. */
  skills: GoalSkillNode[];
  /** The subject a plan skill's answers count for; null for a skill outside every subject. */
  subjectOf: (skillId: string) => string | null;
};

export function startTestTurn({
  attempts,
  setup,
  skills,
  testSkills,
  sittingOutcomes,
}: {
  attempts: PlacementAnswerRow[];
  setup: TestSetup;
  skills: readonly GoalSkillNode[];
  testSkills: readonly TestSkillAnswers[];
  sittingOutcomes: readonly ("correct" | "dontKnow" | "wrong")[];
}): TestTurn {
  const places = new Map(
    skills.map((skill) => {
      const area = setup.areaOf.get(skill.id) ?? skill.sectionTitle;
      const subject = setup.subjects.find((candidate) => area && candidate.areas.includes(area));

      return [skill.id, { area, subject: subject?.key ?? null }] as const;
    }),
  );

  const progress = getTestProgress({
    answers: countPlacementAnswers({ attempts, since: getTestStart(setup) }),
    placeOf: (skillId) => places.get(skillId) ?? { area: null, subject: null },
    record: setup.record,
    sittingOutcomes,
    subjects: setup.subjects,
    testSkills,
  });

  return {
    areaOrder: getAreaOrder(progress.subjects, progress.sitting?.kind === "first"),
    progress,
    setup,
    skills: skills.map((skill) => ({ ...skill, sectionTitle: places.get(skill.id)?.area ?? null })),
    subjectOf: (skillId) => places.get(skillId)?.subject ?? null,
  };
}

/** An exam goal's Focus test asks only inside a sitting, until its promised count. */
export function isAskable(turn: TestTurn | null): boolean {
  return turn ? (turn.progress.sitting?.left ?? 0) > 0 : true;
}

/** The subjects quick questions can check that still have something to ask; none left settles the test. */
export function countOpenSubjects({
  turn,
  undecided,
}: {
  turn: TestTurn;
  undecided: readonly { id: string }[];
}): number {
  const open = new Set(undecided.map((skill) => turn.subjectOf(skill.id)));

  return turn.progress.subjects.filter((subject) => subject.part === null && open.has(subject.key))
    .length;
}
