import { type ExamBlueprint, type Goal } from "@zoonk/db";
import "server-only";
import { matchAreasToSubjects } from "../../exams/_utils/match-areas";
import { findLastPaper, getWrittenSections } from "../../exams/_utils/written-tasks";
import { type ExamPicks, NO_EXAM_PICKS, toChosenStructure } from "../../exams/choices/exam-choices";
import { getWritingSkillIds } from "../../learner/writing-skills";
import { type ExamStructure, topicFrequencySchema } from "../../library/exams/blueprint-contract";
import { type TopicLevel, listTopicLevels } from "../../library/exams/topic-frequency";
import {
  type LearnerBlueprint,
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../library/exams/words/learner-exam";
import { listWrittenTasks } from "../../library/exams/written-tasks";
import { type ExamDomains, readExamDomains } from "../path/exam-domain-size";
import { getWrittenTestAreas } from "../path/graph-areas";
import { type PlanGraph, type PlanSettings } from "../path/plan-state";
import { withoutWrittenPractice } from "../path/written-practice";
import {
  type ExamSubjectShare,
  getAreaShares,
  getExamSubjectShares,
  getLessonShares,
  getScoredAreas,
} from "./exam-subject-shares";

type PlanPicks = ExamPicks & Partial<Pick<PlanSettings, "skippedAreas">>;

type ExamFacts = {
  /** By each notice subject's name, the plan's areas that teach it. */
  areasBySubject?: ReadonlyMap<string, readonly string[]>;
  areaShares: Map<string, number> | null;
  /** What each area's lessons can win of the final score (`getLessonShares`). */
  lessonShares: Map<string, number> | null;
  examSubjects: ExamSubjectShare[] | null;
  examDomains?: ExamDomains;
  scoredAreas?: ReadonlySet<string>;
  topicLevels: TopicLevel[];
  /** The questions of each of the plan's written tests, by its area. */
  writtenTests?: ReadonlyMap<string, ReturnType<typeof listWrittenTasks>>;
  writtenSkillIds?: string[];
};

type NoticeBlueprint = LearnerBlueprint<
  Pick<ExamBlueprint, "edition" | "structure" | "topicFrequency">
>;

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

function listWrittenTests({
  areasBySubject,
  graph,
  structure,
}: {
  areasBySubject: ReadonlyMap<string, readonly string[]>;
  graph: PlanGraph;
  structure: ExamStructure;
}): ExamFacts["writtenTests"] {
  const tasks = listWrittenTasks({ structure });
  const papers = [...new Set(tasks.map(({ section }) => section))];

  const papersOf = new Map(
    structure.subjects.map((subject) => [subject.name, getWrittenSections({ structure, subject })]),
  );

  const tests = [...getWrittenTestAreas(graph)].map((area) => {
    const subject = structure.subjects.find(({ name }) => areasBySubject.get(name)?.includes(area));
    return { area, own: (subject && papersOf.get(subject.name)) ?? [area] };
  });

  const last = findLastPaper({
    papers,
    taken: [...papersOf.values(), ...tests.map(({ own }) => own)].flat(),
    unpaired: tests.filter(({ own }) => !own.some((paper) => papers.includes(paper))).length,
  });

  return new Map(
    tests.map(({ area, own }) => {
      const found = own.some((paper) => papers.includes(paper)) ? own : [last];
      return [area, tasks.filter(({ section }) => found.includes(section))];
    }),
  );
}

async function loadNoticeFacts({
  blueprint: known,
  goal,
  graph,
  picks,
}: {
  blueprint?: NoticeBlueprint | null;
  goal: Pick<Goal, "examBlueprintId" | "kind" | "language">;
  graph: PlanGraph;
  picks: PlanPicks;
}): Promise<ExamFacts> {
  const blueprint = known === undefined ? await loadLearnerBlueprint(goal) : known;

  const stored = readLearnerExamStructure(blueprint);

  const parsed = stored && toChosenStructure({ picks, structure: stored });

  const topicFrequency = topicFrequencySchema.safeParse(blueprint?.topicFrequency).data ?? [];
  const areasBySubject = matchPlanAreas(graph, parsed?.subjects ?? []);
  const topicLevels = parsed ? listTopicLevels({ structure: parsed, topicFrequency }) : [];

  const scoredAreas = parsed && getScoredAreas({ graph, structure: parsed });

  return {
    areaShares: parsed ? getAreaShares({ graph, structure: parsed }) : null,
    areasBySubject,
    ...readExamDomains(parsed, areasBySubject),
    ...(scoredAreas && { scoredAreas }),
    examSubjects: parsed ? getExamSubjectShares({ graph, structure: parsed }) : null,
    lessonShares: parsed
      ? getLessonShares({
          structure: parsed,
          taught: withoutWrittenPractice({
            goal,
            graph,
            settings: { skippedAreas: picks.skippedAreas ?? [] },
          }),
        })
      : null,
    topicLevels: topicLevels.flatMap((level) =>
      (areasBySubject.get(level.subject) ?? []).map((area) => ({ ...level, subject: area })),
    ),
    writtenSkillIds: [...getWritingSkillIds({ graph, structure: stored })],
    ...(parsed && { writtenTests: listWrittenTests({ areasBySubject, graph, structure: parsed }) }),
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
  picks?: PlanPicks;
}): Promise<ExamFacts> | ExamFacts {
  if (goal.kind === "exam") {
    return loadNoticeFacts({ blueprint, goal, graph, picks });
  }

  return { areaShares: null, examSubjects: null, lessonShares: null, topicLevels: [] };
}
