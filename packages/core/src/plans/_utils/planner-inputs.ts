import "server-only";
import { type CourseLevel, type Goal, db } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { type ExamPicks } from "../../exams/choices/exam-choices";
import { loadStartChapters } from "../../language/aims/course-start";
import { type LanguageStart } from "../../language/aims/language-aims";
import { AIM_BANDS } from "../../language/aims/language-bands";
import { loadLanguageStart } from "../../language/levels/current-language-level";
import { knowsScript } from "../../language/reading-lessons/knows-script";
import { loadSkillEvidence } from "../../learner/_utils/load-skill-claims";
import { type LibrarySource, readSurvivorOf } from "../../learner/_utils/plan-library-rows";
import { type ClaimEvent, listClaimed } from "../../learner/_utils/skill-claims";
import { getDayEndRecall } from "../../learner/fsrs-scheduler";
import { getOwnLevel } from "../../learner/placement/placement-contract";
import { getSinglePlanCourseId } from "../../library/curriculum/goal-plan-graph";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { loadSkillPrerequisites } from "../../library/skills/skill-prerequisites";
import { getSkillArea } from "../path/graph-areas";
import { type DifficultyBias, type PlanGraph, type PlanSettings } from "../path/plan-state";
import { type MockMiss, type SkillReadiness } from "../path/skill-order";
import { getLevelFloor } from "./level-bands";
import { loadPlanMockMisses } from "./mock-misses";
import { loadExamFacts } from "./planner-exam-facts";
import { loadGoalPlannerLessons } from "./planner-lessons";
import { loadSkillLessonOrders } from "./skill-lesson-orders";
import { findStartLessonId } from "./start-lesson-id";
import { loadStrongAreas } from "./strong-areas";

export async function resolveMergedSkills({
  from = db,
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

type SkillBands = {
  bands: Map<string, CourseLevel>;
  /** The CEFR level of each skill that has one. */
  cefrLevels?: Map<string, CefrLevel>;
  spokenSkillIds?: Set<string>;
};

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

async function loadSkillBands({
  languageFocus,
  skillIds,
}: {
  languageFocus: LanguageFocus;
  skillIds: string[];
}): Promise<SkillBands> {
  const skills = await db.query.skills.findMany({
    columns: { cefrLevel: true, id: true, level: true, mainMode: true },
    orderBy: { id: "asc" },
    where: { id: { in: [...skillIds] } },
  });

  const bands = new Map(
    skills.flatMap((skill) => (skill.level ? [[skill.id, skill.level] as const] : [])),
  );

  const cefrLevels = new Map(
    skills.flatMap((skill) => (skill.cefrLevel ? [[skill.id, skill.cefrLevel] as const] : [])),
  );

  const spoken = skills.filter((skill) => skill.mainMode === "spokenInteraction");

  // Absent rather than empty, so a plan nothing reorders keeps the inputs key it was saved with.
  return languageFocus === "conversation" && spoken.length > 0
    ? { bands, cefrLevels, spokenSkillIds: new Set(spoken.map((skill) => skill.id)) }
    : { bands, cefrLevels };
}

async function loadReadiness({
  now,
  skillIds,
  timeZone,
  userId,
}: {
  now: Date;
  skillIds: string[];
  timeZone: string;
  userId: string;
}): Promise<Map<string, SkillReadiness>> {
  const rows = await db.query.learnerSkills.findMany({
    orderBy: { skillId: "asc" },
    where: { skillId: { in: [...skillIds] }, userId },
  });

  return new Map(
    rows.map((row) => [
      row.skillId,
      {
        reps: row.reps,
        retrievability: getDayEndRecall({ memory: row, now, timeZone }),
        stability: row.stability,
        state: row.state,
      },
    ]),
  );
}

/**
 * By topic, its place among the course's beginner chapters, or null when every one that teaches it
 * comes before the learner's start. A new plan is laid out before its goal has its course, so the
 * graph's own comes first. Null for any other start, and while no course says.
 */
async function loadCourseStart({
  goal,
  graph,
  start,
}: {
  goal: Pick<Goal, "primaryCourseId">;
  graph: PlanGraph;
  start: LanguageStart | null;
}): Promise<Map<string, number | null> | null> {
  if (start !== "A2") {
    return null;
  }

  const courseId = getSinglePlanCourseId(graph) ?? goal.primaryCourseId;
  const chapters = courseId ? await loadStartChapters({ courseId }) : [];

  if (chapters.length === 0) {
    return null;
  }

  const listPlaces = (passed: boolean) =>
    chapters.flatMap((chapter, index) =>
      chapter.passed === passed
        ? chapter.skillIds.map((id) => [id, passed ? null : index] as const)
        : [],
    );

  // The later of two entries wins: the first chapter ahead that teaches a topic gives its place.
  return new Map<string, number | null>([...listPlaces(true), ...listPlaces(false).toReversed()]);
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
  timeZone,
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
  timeZone: string;
  userId: string;
}) {
  const skillIds = graph.skills.map((skill) => skill.skillId);
  const isExam = goal.kind === "exam";

  const examFactsRead = sources
    ? Promise.resolve(sources.exam)
    : loadPlannerExamFacts({ goal, graph, picks: examPicks });

  const [
    planned,
    prerequisites,
    readiness,
    exam,
    evidence,
    { bands, cefrLevels, spokenSkillIds },
    startLessonId,
    languageStart,
    mockMisses,
    lessonOrders,
    readsScript,
  ] = await Promise.all([
    loadGoalPlannerLessons({ blueprint: sources?.blueprint, goal, graph, userId }),
    // A language's situations each stand on their own, so they follow the graph's order: an edge
    // would hold one back behind every situation without any.
    goal.kind === "language"
      ? new Map<string, string[]>()
      : (sources?.prerequisites ?? loadSkillPrerequisites(skillIds)),
    isExam ? loadReadiness({ now, skillIds, timeZone, userId }) : new Map<string, SkillReadiness>(),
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
    goal.kind === "language" ? loadLanguageStart({ ...goal, userId }) : null,
    isExam ? loadPlanMockMisses({ goalId: goal.id, mockReplan, now }) : new Map<string, MockMiss>(),
    loadSkillLessonOrders(skillIds),
    goal.kind === "language" ? knowsScript({ goal, userId }) : false,
  ]);

  const courseStart = await loadCourseStart({ goal, graph, start: languageStart });

  const lessons = readsScript ? planned.filter((lesson) => !lesson.reading) : planned;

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
    cefrLevels,
    // Absent rather than null, so a plan no course's start decides keeps the key it was saved with.
    ...(courseStart && { courseStart }),
    knownSkillIds: new Set([...knownSkillIds].toSorted()),
    languageStart,
    lessonOrders,
    lessons,
    levelFloor: getLevelFloor(languageStart ? AIM_BANDS[languageStart] : getOwnLevel({ goal })),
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
