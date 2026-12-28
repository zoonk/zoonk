import { type GoalPlan } from "../../_utils/goal-skill-graph";
import { type PlacementItemCandidate } from "../placement-item-choice";
import { listKnownSkillIds } from "../placement-known";
import { type OwnLevel, getUndecidedSkills, isPlacementSettled } from "../placement-steps";
import { countOpenSubjects, startTestTurn } from "./focus-test-setup";
import { findFullTestQuestion, readFullTest } from "./full-focus-test";
import { findNextQuestion } from "./next-placement-skill";
import { type loadEvidence } from "./placement-evidence";
import { type loadGoalExam } from "./placement-goal-exam";
import { type loadPlanBuild } from "./placement-plan-build";
import { readStatuses } from "./placement-statuses";

export type PlacementFacts = Awaited<ReturnType<typeof loadEvidence>> & {
  build: Awaited<ReturnType<typeof loadPlanBuild>>;
  exam: Awaited<ReturnType<typeof loadGoalExam>>;
  items: PlacementItemCandidate[];
  ownLevel: OwnLevel | null;
};

type QuestionInput = { facts: PlacementFacts; plan: GoalPlan; today: Date };

function readTurn({ facts, plan }: Pick<QuestionInput, "facts" | "plan">) {
  const { attempts, exam, sittingOutcomes, testSkills } = facts;

  return exam.test
    ? startTestTurn({
        attempts,
        setup: exam.test,
        sittingOutcomes,
        skills: plan.skills,
        testSkills,
      })
    : null;
}

/** The full test's own reading of the plan, and its next question while it's open. */
function readFull({
  facts,
  knownSkillIds,
  plan,
  today,
  turn,
}: QuestionInput & {
  knownSkillIds: readonly string[];
  turn: NonNullable<ReturnType<typeof readTurn>>;
}) {
  const { attempts, build, exam, items, ownLevel } = facts;

  const full = readFullTest({
    attempts,
    everyTopic: exam.answeredOnly,
    items,
    knownAreas: exam.knownAreas,
    ownLevel,
    plan,
    provenSkillIds: knownSkillIds,
    today,
    turn,
  });

  const preparing = build.writing ? turn.setup.record?.sitting?.preparing : [];

  const found =
    turn.progress.sitting?.kind === "continuation"
      ? findFullTestQuestion({
          attempts,
          full,
          items,
          preparingSkillIds: new Set(preparing),
          waitsForExam: build.waitsForExam,
        })
      : null;

  return { found, full };
}

/** The question to ask now, and whether the test open, or the one a start opens unasked, has any left. */
export function findPlacementQuestion({ facts, plan, today }: QuestionInput) {
  const { build, confirmationAnswers, evidence, exam, items, ownLevel, testSkills } = facts;
  const { answeredOnly, areaShares, focusAreas, knownAreas, quickFormat } = exam;
  const { skills } = plan;
  const turn = readTurn({ facts, plan });

  const { questionStatuses, questions, statuses } = readStatuses({
    answeredOnly,
    answers: confirmationAnswers,
    evidence,
    items,
    knownAreas,
    ownLevel,
    skills,
    testSkills,
    today,
    turn,
  });

  const knownSkillIds = listKnownSkillIds({
    answers: confirmationAnswers,
    evidence,
    skillIds: skills.map((skill) => skill.id),
  });

  const complete = isPlacementSettled({ answeredOnly, skills, statuses });
  const undecided = getUndecidedSkills({ answeredOnly, skills, statuses: questionStatuses });
  const openSubjects = turn ? countOpenSubjects({ turn, undecided }) : 0;
  const sitting = turn?.progress.sitting ?? null;

  const quick = findNextQuestion({
    choice: {
      answeredOnly,
      areaOrder: turn?.areaOrder,
      areaShares,
      evidence,
      focusAreas,
      ownLevel,
      skills: turn?.skills ?? skills,
      statuses: questionStatuses,
    },
    firstSitting: sitting?.kind === "first",
    items: questions,
    preparingSkillIds: build.preparingSkillIds,
    quickFormat,
    waitsForExam: build.waitsForExam,
  });

  const read = { complete, knownSkillIds, openSubjects, statuses, turn, undecided };

  if (!turn) {
    return { ...read, found: quick, full: null, settled: complete };
  }

  const { found, full } = readFull({ facts, knownSkillIds, plan, today, turn });

  if (found) {
    return { ...read, found, full, settled: found.skillId === null };
  }

  const startsFull = !sitting && turn.progress.answers > 0;

  return {
    ...read,
    found: quick,
    full,
    settled: startsFull ? full.questions === 0 : openSubjects === 0,
  };
}
