import { type ExamBlueprint, type Goal } from "@zoonk/db";
import "server-only";
import { matchAreasToSubjects } from "../../exams/_utils/match-areas";
import { type ExamPicks, NO_EXAM_PICKS, toChosenStructure } from "../../exams/choices/exam-choices";
import { getWritingSkillIds } from "../../learner/writing-skills";
import { type ExamStructure, topicFrequencySchema } from "../../library/exams/blueprint-contract";
import { listAnnouncedQuestions } from "../../library/exams/material-formats";
import { type TopicLevel, listTopicLevels } from "../../library/exams/topic-frequency";
import {
  type LearnerBlueprint,
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../library/exams/words/learner-exam";
import { type ExamDomains, readExamDomains } from "../path/exam-domain-size";
import { type PlanGraph } from "../path/plan-state";
import { type ExamSubjectShare, getAreaShares, getExamSubjectShares } from "./exam-subject-shares";

type ExamFacts = {
  announcements: string[];
  areaShares: Map<string, number> | null;
  examSubjects: ExamSubjectShare[] | null;
  examDomains?: ExamDomains;
  topicLevels: TopicLevel[];
  writtenSkillIds?: string[];
};

type NoticeBlueprint = LearnerBlueprint<
  Pick<ExamBlueprint, "edition" | "ownerId" | "structure" | "topicFrequency">
>;

function readNoticeBlueprint(goal: Pick<Goal, "examBlueprintId" | "language">) {
  return goal.examBlueprintId
    ? loadLearnerBlueprint({ examBlueprintId: goal.examBlueprintId, language: goal.language })
    : null;
}

function matchPlanAreas(graph: PlanGraph, subjects: ExamStructure["subjects"]) {
  const areas = [...new Set(graph.skills.flatMap((skill) => skill.area ?? []))];
  const matches = matchAreasToSubjects({ areas, subjects });

  return new Map(
    subjects.map(({ name }, index) => [
      name,
      [name, ...areas.filter((area) => area !== name && matches.get(area) === index)],
    ]),
  );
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

  const topicFrequency = topicFrequencySchema.safeParse(blueprint?.topicFrequency).data ?? [];
  const areasBySubject = matchPlanAreas(graph, parsed?.subjects ?? []);
  const topicLevels = parsed ? listTopicLevels({ structure: parsed, topicFrequency }) : [];

  return {
    announcements: ownerId ? listAnnouncedQuestions(parsed?.formats ?? []) : [],
    areaShares: parsed ? getAreaShares({ graph, structure: parsed }) : null,
    ...readExamDomains(parsed, areasBySubject),
    examSubjects: parsed ? getExamSubjectShares({ graph, structure: parsed }) : null,
    topicLevels: topicLevels.flatMap((level) =>
      (areasBySubject.get(level.subject) ?? []).map((area) => ({ ...level, subject: area })),
    ),
    writtenSkillIds: [...getWritingSkillIds({ graph, structure: stored })],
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

  return { announcements: [], areaShares: null, examSubjects: null, topicLevels: [] };
}
