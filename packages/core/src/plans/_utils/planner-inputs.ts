import "server-only";
import { type CourseLevel, type Goal, and, param, preparedRead, prisma } from "@zoonk/db";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { type ExamPicks } from "../../exams/choices/exam-choices";
import { loadCurrentLanguageLevel } from "../../language/levels/current-language-level";
import { loadSkillEvidence } from "../../learner/_utils/load-skill-claims";
import { type LibrarySource, readSurvivorOf } from "../../learner/_utils/plan-library-rows";
import { type ClaimEvent, listClaimed } from "../../learner/_utils/skill-claims";
import { toSkillStatus } from "../../learner/_utils/skill-status";
import { getOwnLevel } from "../../learner/placement/placement-contract";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { loadSkillPrerequisites } from "../../library/skills/skill-prerequisites";
import { getSkillArea } from "../path/graph-areas";
import { type DifficultyBias, type PlanGraph, type PlanSettings } from "../path/plan-state";
import { type MockMiss, type SkillReadiness } from "../path/skill-order";
import { getLevelFloor } from "./level-bands";
import { loadPlanMockMisses } from "./mock-misses";
import { loadExamFacts } from "./planner-exam-facts";
import { loadGoalPlannerLessons } from "./planner-lessons";
import { findStartLessonId } from "./start-lesson-id";
import { loadStrongAreas } from "./strong-areas";

export async function resolveMergedSkills({
  from = prisma,
  graph,
  skippedAreas,
}: {
  graph: PlanGraph;
  from?: LibrarySource;
  skippedAreas: readonly string[];
}): Promise<PlanGraph> {
  const survivorOf = await readSurvivorOf(
    graph.skills.map((skill) => skill.skillId),
    from,
  );

  const groups = Map.groupBy(graph.skills, (skill) => survivorOf(skill.skillId));
  const skipped = new Set(skippedAreas);
  const selected = new Map<PlanGraph["skills"][number], PlanGraph["skills"][number]>();

  for (const [skillId, group] of groups) {
    const active = group.filter((skill) => !skipped.has(getSkillArea(skill)));
    const kept = active.length > 0 ? active : group;
    const chosen = kept.find((skill) => skill.skillId === skillId) ?? kept[0];

    if (chosen) {
      const { outlined: _outlined, ...skill } = chosen;

      selected.set(chosen, {
        ...skill,
        skillId,
        ...(group.every((entry) => entry.outlined === true) && { outlined: true }),
      });
    }
  }

  const skills = graph.skills.flatMap((skill) => selected.get(skill) ?? []);
  return { ...graph, skills };
}

type SkillBands = { bands: Map<string, CourseLevel>; spokenSkillIds?: Set<string> };

export function loadPlannerExamFacts({
  blueprint,
  goal,
  graph,
  picks,
}: Pick<Parameters<typeof loadExamFacts>[0], "blueprint" | "goal" | "graph" | "picks">) {
  return Promise.resolve(
    loadExamFacts({
      blueprint,
      goal,
      graph: { ...graph, skills: graph.skills.filter((skill) => !skill.extra) },
      picks,
    }),
  );
}

const readSkillBands = preparedRead({ skillIds: param.uuids }, (values) =>
  prisma.orm.public.Skill.where((row) => row.id.in(values.skillIds))
    .orderBy((row) => row.id.asc())
    .select("id", "level", "mainMode")
    .prepared.all(),
);

async function loadSkillBands({
  languageFocus,
  skillIds,
}: {
  languageFocus: LanguageFocus;
  skillIds: string[];
}): Promise<SkillBands> {
  const skills = await readSkillBands({ skillIds });

  const bands = new Map(
    skills.flatMap((skill) => (skill.level ? [[skill.id, skill.level] as const] : [])),
  );

  const spoken = skills.filter((skill) => skill.mainMode === "spokenInteraction");

  // Absent rather than empty, so a plan nothing reorders keeps the inputs key it was saved with.
  return languageFocus === "conversation" && spoken.length > 0
    ? { bands, spokenSkillIds: new Set(spoken.map((skill) => skill.id)) }
    : { bands };
}

const readLearnerSkills = preparedRead({ skillIds: param.uuids, userId: param.uuid }, (values) =>
  prisma.orm.public.LearnerSkill.where((row) =>
    and(row.skillId.in(values.skillIds), row.userId.eq(values.userId)),
  )
    .orderBy((row) => row.skillId.asc())
    .prepared.all(),
);

async function loadReadiness({
  skillIds,
  targetDate,
  userId,
}: {
  skillIds: string[];
  targetDate: Date | null;
  userId: string;
}): Promise<Map<string, SkillReadiness>> {
  if (!targetDate) {
    return new Map();
  }

  const rows = await readLearnerSkills({ skillIds, userId });

  return new Map(
    rows.map((row) => {
      const status = toSkillStatus({ learnerSkill: row, now: targetDate });

      return [
        row.skillId,
        {
          reps: row.reps,
          retrievabilityAtTarget: status.retrievability,
          stability: row.stability,
          state: status.state,
        },
      ];
    }),
  );
}

export async function loadPlannerInputs({
  difficultyBias,
  examPicks,
  goal,
  graph,
  languageFocus,
  mockReplan,
  now,
  sources,
  userId,
}: {
  difficultyBias: DifficultyBias;
  examPicks?: ExamPicks;
  goal: Parameters<typeof findStartLessonId>[0] & Pick<Goal, "examBlueprintId">;
  graph: PlanGraph;
  languageFocus: LanguageFocus;
  mockReplan: PlanSettings["mockReplan"];
  now: Date;
  sources?: {
    blueprint: LearnerExamBlueprint | null;
    exam: Awaited<ReturnType<typeof loadPlannerExamFacts>>;
    readPlanEvents: () => Promise<ClaimEvent[]>;
    prerequisites: Awaited<ReturnType<typeof loadSkillPrerequisites>>;
  };
  userId: string;
}) {
  const skillIds = graph.skills.map((skill) => skill.skillId);
  const isExam = goal.kind === "exam";

  const examFactsRead = sources
    ? Promise.resolve(sources.exam)
    : loadPlannerExamFacts({ goal, graph, picks: examPicks });

  const [
    lessons,
    prerequisites,
    readiness,
    exam,
    evidence,
    { bands, spokenSkillIds },
    startLessonId,
    currentLanguageLevel,
    mockMisses,
  ] = await Promise.all([
    loadGoalPlannerLessons({ blueprint: sources?.blueprint, goal, graph, userId }),
    sources?.prerequisites ?? loadSkillPrerequisites(skillIds),
    loadReadiness({ skillIds, targetDate: isExam ? now : null, userId }),
    examFactsRead,
    examFactsRead.then(({ writtenSkillIds }) =>
      loadSkillEvidence({
        goalId: goal.id,
        planEvents: sources?.readPlanEvents(),
        skillIds,
        userId,
        writingFact: { examBlueprintId: goal.examBlueprintId, skillIds: new Set(writtenSkillIds) },
      }),
    ),
    isExam
      ? ({ bands: new Map() } satisfies SkillBands as SkillBands)
      : loadSkillBands({
          languageFocus: goal.kind === "language" ? languageFocus : "balanced",
          skillIds,
        }),
    findStartLessonId(goal),
    loadCurrentLanguageLevel({ ...goal, userId }, { forPlanning: true }),
    isExam ? loadPlanMockMisses({ goalId: goal.id, mockReplan, now }) : new Map<string, MockMiss>(),
  ]);

  const { writtenSkillIds, ...examFacts } = exam;

  const { answeredWrong, claims, known: knownSkillIds } = evidence;
  const missedSkillIds = listClaimed({ claim: "gap", claims });

  const unprovenWrittenSkillIds = (writtenSkillIds ?? []).filter(
    (id) => claims.get(id) !== "confirmed" && claims.get(id) !== "toConfirm",
  );

  const strongAreas =
    difficultyBias === "harder"
      ? await loadStrongAreas({ graph, lessons, userId })
      : new Set<string>();

  return {
    answeredWrongSkillIds: new Set([...answeredWrong].toSorted()),
    bands,
    currentLanguageLevel,
    knownSkillIds: new Set([...knownSkillIds].toSorted()),
    lessons,
    levelFloor: getLevelFloor(
      getOwnLevel({
        goal: currentLanguageLevel ? { details: { level: currentLanguageLevel } } : goal,
      }),
    ),
    missedSkillIds: new Set([...missedSkillIds].toSorted()),
    // Absent rather than empty, so a plan no mock reorders keeps the inputs key it was saved with.
    ...(mockMisses.size > 0 && { mockMisses }),
    prerequisites: new Map([...prerequisites].toSorted(([a], [b]) => a.localeCompare(b))),
    readiness,
    ...(spokenSkillIds && { spokenSkillIds }),
    startLessonId,
    strongAreas: new Set([...strongAreas].toSorted()),
    unprovenWrittenSkillIds,
    writtenSkillIds,
    ...examFacts,
  };
}
