import { type Goal, count, db, matching, sql, tables } from "@zoonk/db";
import "server-only";
import { type ExamPicks } from "../../exams/choices/exam-choices";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { getItemAudienceFilter } from "../../library/items/item-field";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import { type QuestionBank } from "../../library/items/question-bank";
import { loadExamFacts } from "../../plans/_utils/planner-exam-facts";
import { readCourseWeights } from "../../plans/path/course-weights";
import { weighGraphForExam } from "../../plans/path/exam-weights";
import { type PlanGraph } from "../../plans/path/plan-state";
import { getSkillImportance } from "../preparation-math";

type ImportanceSkill = { memberSkillIds: readonly string[]; skillId: string };

async function loadBankDifficulty({
  bank,
  examBlueprintId,
  skillIds,
}: {
  bank: QuestionBank;
  examBlueprintId: string | null;
  skillIds: string[];
}): Promise<Map<string, { count: number; sum: number }>> {
  const rows = await db
    .select({
      count: count(),
      skillId: tables.items.skillId,
      sum: sql<number>`sum(${tables.items.difficulty})::float8`,
    })
    .from(tables.items)
    .where(
      matching.items({
        difficulty: { isNotNull: true },
        skillId: { in: [...skillIds] },
        ...getItemAudienceFilter({ bank, examBlueprintId }),
      }),
    )
    .groupBy(tables.items.skillId);

  return new Map(rows.map(({ skillId, ...difficulty }) => [skillId, difficulty]));
}

function getGraphDifficulty({ last, round }: { last: number; round: number | null }) {
  return round === null || last === 0 ? 0 : round / last - 1 / 2;
}

export async function loadSkillImportance({
  blueprint,
  goal,
  graph,
  picks,
  skills,
  survivorOf,
}: {
  blueprint?: LearnerExamBlueprint | null;
  picks: ExamPicks;
  goal: Pick<
    Goal,
    "details" | "examBlueprintId" | "id" | "kind" | "language" | "primaryCourseId" | "userId"
  > | null;
  graph: PlanGraph;
  skills: readonly ImportanceSkill[];
  survivorOf: (skillId: string) => string;
}): Promise<{
  importance: Map<string, number>;
  sectionWeights: Map<string, number> | null;
  writtenTests: Awaited<ReturnType<typeof loadExamFacts>>["writtenTests"];
}> {
  const members = [...new Set(skills.flatMap((skill) => skill.memberSkillIds))];

  const [facts, bank] = await Promise.all([
    goal ? loadExamFacts({ blueprint, goal, graph, picks }) : null,
    loadQuestionBank({ goal, graph }).then((questionBank) =>
      loadBankDifficulty({
        bank: questionBank,
        examBlueprintId: goal?.examBlueprintId ?? null,
        skillIds: members,
      }),
    ),
  ]);

  const weighed = weighGraphForExam({
    areaShares: facts?.areaShares ?? null,
    courseWeights: goal ? readCourseWeights(goal.details) : null,
    graph,
    topicLevels: facts?.topicLevels ?? [],
  });

  const graphSkills = new Map(weighed.skills.map((skill) => [survivorOf(skill.skillId), skill]));

  const last = Math.max(0, ...graph.skills.map((skill) => skill.round));

  const importance = new Map(
    skills.map((skill) => {
      const graphSkill = graphSkills.get(skill.skillId);
      const counts = skill.memberSkillIds.flatMap((id) => bank.get(id) ?? []);
      const rated = counts.reduce((sum, entry) => sum + entry.count, 0);

      const difficulty =
        rated > 0
          ? counts.reduce((sum, entry) => sum + entry.sum, 0) / rated
          : getGraphDifficulty({ last, round: graphSkill?.round ?? null });

      return [
        skill.skillId,
        getSkillImportance({ difficulty, weight: graphSkill?.weight ?? 1 }),
      ] as const;
    }),
  );

  return {
    importance,
    sectionWeights: facts?.areaShares ?? null,
    writtenTests: facts?.writtenTests,
  };
}
