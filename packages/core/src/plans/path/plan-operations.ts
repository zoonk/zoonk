import { type GoalKind } from "@zoonk/db";
import { REPLACES_EXAM_SUBJECT } from "../../exams/choices/exam-choice-contract";
import { type PathOperation } from "../path-plan-contract";
import { type AddedSkill, type PlanOperation } from "../plan-contract";
import { applyAreaOperation, isAreaOperation } from "./area-operations";
import { applyDeepening } from "./deepen-units";
import { getWrittenTestAreas } from "./graph-areas";
import { applyLanguageOperation } from "./language-operations";
import { toIsoDate } from "./plan-date";
import { type PlanState } from "./plan-state";
import { applyStudyOperation, isStudyOperation } from "./study-operations";

export type PlanOperationError =
  | "audienceChangeUnavailable"
  | "badMockDay"
  | "baseChoiceClosed"
  | "extraUnavailable"
  | "notExam"
  | "notLanguage"
  | "nothingLeft"
  | "pastDate"
  | "plusRequired"
  | "tooCloseToExam"
  | "tooManyMocks"
  | "unknownArea"
  | "unknownChapter";

type OperationResult = { error: PlanOperationError } | { state: PlanState };

function addSkills({
  goalKind,
  skills,
  state,
}: {
  goalKind: GoalKind;
  skills: readonly AddedSkill[];
  state: PlanState;
}): PlanState {
  const present = new Set(
    [...state.graph.skills, ...(state.graph.extraSkills ?? [])].map((skill) => skill.skillId),
  );

  const asked = goalKind === "language" ? { asked: true } : {};
  const named = new Set(skills.map((skill) => skill.skillId));
  const writtenTests = goalKind === "exam" ? getWrittenTestAreas(state.graph) : new Set();

  // One the plan already names can be a topic it has no lessons on, which the learner now asks for.
  const current = state.graph.skills.map((skill) =>
    named.has(skill.skillId)
      ? { ...skill, ...asked, ...(goalKind === "exam" && skill.outcome && { asked: true }) }
      : skill,
  );

  const graphSkills = skills
    .filter((skill) => !present.has(skill.skillId))
    .reduce((list, added) => {
      const index = Math.max(
        0,
        list.findIndex((skill) => skill.skillId === added.beforeSkillId),
      );

      const anchor = list[index];
      const area = added.area ?? anchor?.area ?? null;

      const skill = {
        area,
        ...asked,
        // Lessons on a written test are asked for, and answers still show what they can do.
        ...(writtenTests.has(area) && { asked: true, outcome: true }),
        ...(added.courseId && { courseIds: [added.courseId] }),
        lessons: added.lessons,
        name: added.name,
        round: added.round ?? anchor?.round ?? 0,
        skillId: added.skillId,
        topics: [],
        weight: anchor?.weight ?? null,
      };

      return [...list.slice(0, index), skill, ...list.slice(index)];
    }, current);

  return { ...state, graph: { ...state.graph, skills: graphSkills } };
}

function withTargetDate({
  noticeDate,
  state,
  targetDate,
  today,
}: {
  noticeDate?: string;
  state: PlanState;
  targetDate: string;
  today: string;
}): OperationResult {
  if (targetDate <= today) {
    return { error: "pastDate" };
  }

  return {
    state: {
      ...state,
      goal: { ...state.goal, targetDate },
      settings: { ...state.settings, ...(noticeDate === undefined ? {} : { noticeDate }) },
    },
  };
}

function setExamChoice({
  operation,
  state,
}: {
  operation: Extract<PlanOperation, { kind: "setExamChoice" }>;
  state: PlanState;
}): PlanState {
  if (REPLACES_EXAM_SUBJECT in operation) {
    const examSubjects = state.settings.examSubjects.flatMap((name) =>
      name === operation.group ? operation.subjects : [name],
    );

    return { ...state, settings: { ...state.settings, examSubjects: [...new Set(examSubjects)] } };
  }

  const choice = { group: operation.group, subjects: operation.subjects };
  const current = state.settings.examChoices;
  const isPicked = current.some((item) => item.group === operation.group);

  const examChoices = isPicked
    ? current.map((item) => (item.group === operation.group ? choice : item))
    : [...current, choice];

  return { ...state, settings: { ...state.settings, examChoices } };
}

function applyOperation({
  goalKind,
  operation,
  state,
  today,
}: {
  goalKind: GoalKind;
  operation: Exclude<PathOperation, { kind: "deepenTopic" | "setAudience" }>;
  state: PlanState;
  today: string;
}): OperationResult {
  if (isAreaOperation(operation)) {
    return applyAreaOperation({ operation, state });
  }

  if (isStudyOperation(operation)) {
    return applyStudyOperation({ goalKind, operation, state });
  }

  switch (operation.kind) {
    case "setTargetDate":
      return goalKind === "exam"
        ? withTargetDate({ state, targetDate: operation.targetDate, today })
        : { error: "notExam" };
    case "skipActivities":
      return {
        state: {
          ...state,
          settings: {
            ...state.settings,
            skippedActivities: [
              ...new Set([...state.settings.skippedActivities, ...operation.activities]),
            ],
          },
        },
      };
    case "restoreActivities":
      return {
        state: {
          ...state,
          settings: {
            ...state.settings,
            skippedActivities: state.settings.skippedActivities.filter(
              (activity) => !operation.activities.includes(activity),
            ),
          },
        },
      };
    case "addSkills":
      return { state: addSkills({ goalKind, skills: operation.skills, state }) };
    case "followNotice":
      return { state };
    case "setNoticeDate":
      return withTargetDate({
        noticeDate: operation.targetDate,
        state,
        targetDate: operation.targetDate,
        today,
      });
    case "setExamChoice":
      return { state: setExamChoice({ operation, state }) };
    case "addEasyRound":
    case "moveChapters":
    case "setAim":
    case "setLanguageFocus":
      return applyLanguageOperation({ goalKind, operation, state });
    default:
      return operation satisfies never;
  }
}

/** The first operation that can't apply stops the change, so none of it applies. */
export function applyPlanOperations({
  goalKind,
  operations,
  state,
  today,
}: {
  goalKind: GoalKind;
  operations: readonly PathOperation[];
  state: PlanState;
  today: Date;
}): OperationResult {
  const options = { goalKind, today: toIsoDate(today) };

  return operations.reduce<OperationResult>(
    (result, operation) => {
      if ("error" in result) {
        return result;
      }

      if (operation.kind === "setAudience") {
        return { error: "audienceChangeUnavailable" };
      }

      return operation.kind === "deepenTopic"
        ? applyDeepening({ operation, state: result.state })
        : applyOperation({ ...options, operation, state: result.state });
    },
    { state },
  );
}
