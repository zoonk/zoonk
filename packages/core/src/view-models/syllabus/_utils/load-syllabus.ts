import "server-only";
import { type Goal, type PlanItem, and, prisma, related } from "@zoonk/db";
import { readExamPicks } from "../../../exams/choices/exam-choices";
import { loadClaimEvents } from "../../../learner/_utils/load-skill-claims";
import {
  type LibrarySource,
  readSkillPrerequisiteMap,
} from "../../../learner/_utils/plan-library-rows";
import { type ClaimEvent, listKnownSkills } from "../../../learner/_utils/skill-claims";
import { type SavedPlan } from "../../../learner/facts/saved-plan";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../../library/exams/words/learner-exam";
import { listTaughtStandInSkills } from "../../../lookahead/plan-outline-needs";
import { readPlanItemFacts } from "../../../plans/_utils/plan-item-facts";
import { loadWrittenPracticeView } from "../../../plans/_utils/written-practice-view";
import { getSkillArea } from "../../../plans/path/graph-areas";
import { type PathItem } from "../../../plans/path/path-item";
import { LEARN_KINDS } from "../../../plans/path/plan-item-rules";
import { type PlanGraph, parsePlanGraph, parsePlanSettings } from "../../../plans/path/plan-state";
import { loadAreaCourses, loadChapterTitles, withSkills } from "./syllabus-content";
import {
  type SyllabusInput,
  type SyllabusItem,
  type SyllabusSkill,
  hasSyllabusNotice,
} from "./syllabus-input";
import { getPastBasicsSkillIds, withTestedOutSkills } from "./syllabus-known-skills";
import { loadNotice } from "./syllabus-notice";
import { getSkillSubjects } from "./syllabus-subjects";

const ITEM_COLUMNS = [
  "chapterId",
  "facts",
  "id",
  "kind",
  "lessonId",
  "lessons",
  "skillId",
  "status",
  "titleSnapshot",
] as const satisfies readonly (keyof PlanItem)[];

/** Copies only these fields: saved items carry more, and every reader of the cached input decodes all of it. */
function toSyllabusItem(item: SyllabusItem & { facts?: unknown }): SyllabusItem {
  const subject = readPlanItemFacts(item.facts)?.subject;

  return {
    chapterId: item.chapterId,
    ...(subject && { subject }),
    id: item.id,
    kind: item.kind,
    lessonId: item.lessonId,
    lessons: item.lessons,
    skillId: item.skillId,
    status: item.status,
    titleSnapshot: item.titleSnapshot,
  };
}

function toSkills(graph: PlanGraph): SyllabusSkill[] {
  return graph.skills.map((skill) => ({
    area: getSkillArea(skill),
    ...(skill.extra && { extra: true }),
    name: skill.name,
    skillId: skill.skillId,
    topics: skill.topics ?? [],
  }));
}

function fromSavedPlan(
  goal: Partial<Pick<Goal, "primaryCourseId">>,
  saved: SavedPlan | null,
  path: readonly PathItem[] | undefined,
) {
  const facts = new Map(saved?.items.map((item) => [item.id, item.facts]));

  return saved
    ? {
        goal: { primaryCourseId: goal.primaryCourseId ?? null },
        graph: saved.graph,
        items: path
          ? path
              .filter((item) => LEARN_KINDS.has(item.kind) && item.status !== "skipped")
              .map((item) =>
                toSyllabusItem({
                  ...item,
                  facts: facts.get(item.id ?? ""),
                  id: item.id ?? item.key,
                  titleSnapshot: item.title,
                }),
              )
          : saved.items
              .filter((item) => LEARN_KINDS.has(item.kind) && item.status !== "skipped")
              .map((item) => toSyllabusItem(item)),
        settings: saved.settings,
      }
    : null;
}

async function readSyllabusPlan(
  goal: Pick<Goal, "id"> & Partial<Pick<Goal, "primaryCourseId">>,
  savedPlan?: SavedPlan | null,
  path?: readonly PathItem[],
) {
  if (savedPlan !== undefined) {
    return fromSavedPlan(goal, savedPlan, path);
  }

  const plan = await prisma.orm.public.Plan.where({ goalId: goal.id })
    .select("graph", "settings")
    .include("goal", (row) => row.select("primaryCourseId"))
    .include("items", (items) =>
      items
        .where((item) => and(item.kind.in([...LEARN_KINDS]), item.status.neq("skipped")))
        .orderBy((item) => item.position.asc())
        .select(...ITEM_COLUMNS),
    )
    .first();

  return plan && { ...plan, goal: related(plan.goal), items: plan.items.map(toSyllabusItem) };
}

export async function loadSyllabusMembership(goal: Pick<Goal, "id">) {
  const plan = await readSyllabusPlan(goal);

  return (
    plan && {
      items: plan.items,
      skills: toSkills(parsePlanGraph(plan.graph)),
      skippedAreas: parsePlanSettings(plan.settings).skippedAreas,
    }
  );
}

/** Returns null without a plan; GET callers should share their already-read blueprint and saved plan. */
export async function loadSyllabusInput(
  goal: Pick<
    Goal,
    "createdAt" | "examBlueprintId" | "id" | "kind" | "language" | "targetDate" | "userId"
  > &
    Partial<Pick<Goal, "details" | "primaryCourseId" | "timezone">>,
  {
    blueprint,
    path,
    readClaims,
    savedPlan,
    taughtStandIns,
  }: {
    blueprint?: LearnerExamBlueprint | null | Promise<LearnerExamBlueprint | null>;
    path?: readonly PathItem[];
    readClaims?: (skillIds: readonly string[]) => Promise<ClaimEvent[]>;
    savedPlan?: SavedPlan | null;
    taughtStandIns?: Promise<Set<string>>;
  } = {},
): Promise<SyllabusInput | null> {
  const blueprintRead =
    blueprint === undefined && goal.kind === "exam" && goal.examBlueprintId
      ? loadLearnerBlueprint({ examBlueprintId: goal.examBlueprintId, language: goal.language })
      : (blueprint ?? null);

  const [plan, knownBlueprint] = await Promise.all([
    readSyllabusPlan(goal, savedPlan, path),
    blueprintRead,
  ]);

  if (!plan) {
    return null;
  }

  const graph = parsePlanGraph(plan.graph);
  const graphSkillIds = new Set(graph.skills.map((skill) => skill.skillId));
  const from: LibrarySource = savedPlan === undefined ? prisma : "shared";
  const picks = readExamPicks(plan.settings);

  const [
    items,
    areaCourses,
    chapterTitles,
    claimEvents,
    prerequisites,
    taughtSkillIds,
    notice,
    writtenPractice,
  ] = await Promise.all([
    withSkills({ from, graphSkillIds, items: plan.items }).then((withOwn) =>
      withTestedOutSkills({ graphSkillIds, items: withOwn }),
    ),
    loadAreaCourses(graph, from),
    loadChapterTitles(plan.items, from),
    readClaims
      ? readClaims([...graphSkillIds])
      : loadClaimEvents({ goalId: goal.id, skillIds: [...graphSkillIds], userId: goal.userId }),
    readSkillPrerequisiteMap([...graphSkillIds], from),
    taughtStandIns ??
      listTaughtStandInSkills({
        blueprint: knownBlueprint,
        goal: { ...goal, primaryCourseId: plan.goal.primaryCourseId },
        graph,
        items: plan.items,
      }),
    loadNotice(goal, knownBlueprint, picks),
    loadWrittenPracticeView({
      goal: { ...goal, timezone: goal.timezone ?? null },
      graph,
      settings: parsePlanSettings(plan.settings),
      structure: knownBlueprint ? readLearnerExamContent(knownBlueprint).structure : null,
    }),
  ]);

  const settings = parsePlanSettings(plan.settings);
  const pastBasicsSkillIds = getPastBasicsSkillIds({ graph, items, prerequisites, settings });

  const skippedBaseIds = new Set(
    settings.baseChoices.flatMap((entry) => (entry.choice === "skip" ? [entry.skillId] : [])),
  );

  // Choosing to skip basics is not proof of knowledge until practice confirms it.
  const passedOver = (skillId: string) =>
    skippedBaseIds.has(skillId) || pastBasicsSkillIds.has(skillId);

  return {
    areaCourses,
    chapterTitles,
    items,
    knownSkillIds: listKnownSkills({ events: claimEvents, passedOver }),
    notice,
    pastBasicsSkillIds,
    skills: toSkills(graph),
    skippedAreas: settings.skippedAreas,
    skippedBaseIds,
    taughtSkillIds,
    writtenPractice,
  };
}

async function loadPlanSubjects(
  goal: Pick<Goal, "examBlueprintId" | "id" | "kind" | "language">,
  blueprint?: LearnerExamBlueprint | null,
  savedPlan?: Pick<SavedPlan, "graph" | "settings"> | null,
): Promise<{ graph: PlanGraph; hasNotice: boolean; subjects: Map<string, string> }> {
  const [plan, notice] = await Promise.all([
    savedPlan === undefined
      ? prisma.orm.public.Plan.where({ goalId: goal.id }).select("graph").first()
      : savedPlan,
    loadNotice(goal, blueprint, savedPlan ? readExamPicks(savedPlan.settings) : undefined),
  ]);

  const graph = parsePlanGraph(plan?.graph);

  const hasNotice = hasSyllabusNotice(notice);

  if (graph.skills.length === 0) {
    return { graph, hasNotice, subjects: new Map() };
  }

  const areaCourses = await loadAreaCourses(graph, savedPlan === undefined ? prisma : "shared");

  return {
    graph,
    hasNotice,
    subjects: getSkillSubjects({
      areaCourses,
      notice,
      skills: toSkills(graph).filter((skill) => !skill.extra),
    }),
  };
}

/** Returns no labels with fewer than two subjects; GET callers should share their blueprint and saved plan. */
export async function loadSkillSubjects(
  goal: Pick<Goal, "examBlueprintId" | "id" | "kind" | "language"> | null,
  blueprint?: LearnerExamBlueprint | null,
  savedPlan?: Pick<SavedPlan, "graph" | "settings"> | null,
): Promise<Map<string, string>> {
  if (!goal) {
    return new Map();
  }

  const { subjects } = await loadPlanSubjects(goal, blueprint, savedPlan);
  return subjects;
}

export async function loadSkillGroups(
  goal: Pick<Goal, "examBlueprintId" | "id" | "kind" | "language">,
): Promise<Map<string, string> | null> {
  const { subjects } = await loadPlanSubjects(goal);
  return subjects.size > 0 ? subjects : null;
}
