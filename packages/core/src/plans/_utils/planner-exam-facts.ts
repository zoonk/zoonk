import { type ExamBlueprint, type Goal } from "@zoonk/db";
import "server-only";
import { type ExamPicks, NO_EXAM_PICKS, toChosenStructure } from "../../exams/choices/exam-choices";
import { getWeeklyMockMinutes, listMockClocks } from "../../exams/mocks/mock-plan";
import { toMockStructure } from "../../exams/mocks/mock-structure";
import { getWritingSkillIds } from "../../learner/writing-skills";
import {
  type ExamStructure,
  examEditionSchema,
  topicFrequencySchema,
} from "../../library/exams/blueprint-contract";
import { listAnnouncedQuestions } from "../../library/exams/material-formats";
import { type TopicLevel, listTopicLevels } from "../../library/exams/topic-frequency";
import {
  type LearnerBlueprint,
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../library/exams/words/learner-exam";
import { type ExamDomains, readExamDomains } from "../planner/exam-domain-size";
import { type MockClock } from "../planner/mock-identity";
import { type PlanGraph } from "../planner/plan-state";
import { type ExamSubjectShare } from "../planner/selected-coverage";
import { getAreaShares, getExamSubjectShares } from "./exam-subject-shares";

type ExamFacts = {
  announcements: string[];
  areaShares: Map<string, number> | null;
  examSubjects: ExamSubjectShare[] | null;
  examDomains?: ExamDomains;
  fullMockMinutes: number;
  materialExam: boolean;
  mockClocks: MockClock[];
  mockMinutes: number;
  shortMockMinutes: number | null;
  topicLevels: TopicLevel[];
  writtenSkillIds?: string[];
  writingNotice?: { classTest: boolean; picks: ExamPicks; structure: ExamStructure };
};

type NoticeBlueprint = LearnerBlueprint<
  Pick<ExamBlueprint, "edition" | "ownerId" | "structure" | "topicFrequency">
>;

function readNoticeBlueprint(goal: Pick<Goal, "examBlueprintId" | "language">) {
  return goal.examBlueprintId
    ? loadLearnerBlueprint({ examBlueprintId: goal.examBlueprintId, language: goal.language })
    : null;
}

function readQuestionCount(blueprint: NoticeBlueprint | null) {
  return examEditionSchema.safeParse(blueprint?.edition).data?.questionCount ?? null;
}

async function loadNoticeFacts({
  blueprint: known,
  goal,
  graph,
  picks,
}: {
  blueprint?: NoticeBlueprint | null;
  goal: Pick<Goal, "examBlueprintId" | "language">;
  graph: PlanGraph;
  picks: ExamPicks;
}): Promise<ExamFacts> {
  const blueprint = known === undefined ? await readNoticeBlueprint(goal) : known;

  const stored = readLearnerExamStructure(blueprint);

  const parsed = stored && toChosenStructure({ picks, structure: stored });
  const ownerId = blueprint?.ownerId ?? null;
  const noticeQuestions = readQuestionCount(blueprint);

  const structure = parsed && toMockStructure({ noticeQuestions, ownerId, structure: parsed });

  const topicFrequency = topicFrequencySchema.safeParse(blueprint?.topicFrequency).data ?? [];

  return {
    announcements: ownerId ? listAnnouncedQuestions(parsed?.formats ?? []) : [],
    areaShares: parsed ? getAreaShares({ graph, structure: parsed }) : null,
    ...readExamDomains(parsed),
    examSubjects: parsed ? getExamSubjectShares({ graph, structure: parsed }) : null,
    fullMockMinutes: getWeeklyMockMinutes({ fullLength: true, structure }),
    materialExam: ownerId !== null,
    mockClocks: listMockClocks(structure),
    mockMinutes: getWeeklyMockMinutes({ fullLength: false, structure }),
    shortMockMinutes: ownerId ? getWeeklyMockMinutes({ fullLength: true, structure }) : null,
    writtenSkillIds: [...getWritingSkillIds({ graph, structure: stored })],
    ...(stored && { writingNotice: { classTest: Boolean(ownerId), picks, structure: stored } }),
    topicLevels: parsed ? listTopicLevels({ structure: parsed, topicFrequency }) : [],
  };
}

export function loadExamFacts({
  blueprint,
  goal,
  graph,
  picks = NO_EXAM_PICKS,
}: {
  blueprint?: NoticeBlueprint | null;
  goal: Pick<Goal, "examBlueprintId" | "kind" | "language">;
  graph: PlanGraph;
  picks?: ExamPicks;
}): Promise<ExamFacts> | ExamFacts {
  if (goal.kind === "exam") {
    return loadNoticeFacts({ blueprint, goal, graph, picks });
  }

  return {
    announcements: [],
    areaShares: null,
    examSubjects: null,
    fullMockMinutes: getWeeklyMockMinutes({ fullLength: true, structure: null }),
    materialExam: false,
    mockClocks: listMockClocks(null),
    mockMinutes: getWeeklyMockMinutes({ fullLength: false, structure: null }),
    shortMockMinutes: null,
    topicLevels: [],
  };
}
