import "server-only";
import { type Goal, db } from "@zoonk/db";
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
import { readPlanItemFacts } from "../../../plans/_utils/plan-item-facts";
import { loadWrittenPracticeView } from "../../../plans/_utils/written-practice-view";
import { getSkillArea } from "../../../plans/path/graph-areas";
import { type PathItem } from "../../../plans/path/path-item";
import { LEARN_KINDS } from "../../../plans/path/plan-item-rules";
import {
  type PlanGraph,
  type PlanSettings,
  parsePlanGraph,
  parsePlanSettings,
} from "../../../plans/path/plan-state";
import { listWrittenPractice } from "../../../plans/path/written-practice";
import { loadAreaCourses, loadChapterTitles, withSkills } from "./syllabus-content";
import { type SyllabusInput, type SyllabusItem, type SyllabusSkill } from "./syllabus-input";
import { getPastBasicsSkillIds, withTestedOutSkills } from "./syllabus-known-skills";
import { loadNotice } from "./syllabus-notice";
import { getSkillSubjects } from "./syllabus-subjects";

const itemSelect = {
  columns: {
    chapterId: true,
    facts: true,
    id: true,
    kind: true,
    lessonId: true,
    lessons: true,
    skillId: true,
    status: true,
    titleSnapshot: true,
  },
} as const;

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

function toSkills({
  goal,
  graph,
  settings = { skippedAreas: [] },
}: {
  goal: Pick<Goal, "kind">;
  graph: PlanGraph;
  settings?: Pick<PlanSettings, "skippedAreas">;
}): SyllabusSkill[] {
  const written = listWrittenPractice({ goal, graph, settings });

  return graph.skills.map((skill) => ({
    area: getSkillArea(skill),
    ...(skill.extra && { extra: true }),
    name: skill.name,
    skillId: skill.skillId,
    topics: skill.topics ?? [],
    ...(written.has(skill) && { written: true }),
  }));
}

function fromSavedPlan(saved: SavedPlan | null, path: readonly PathItem[] | undefined) {
  const facts = new Map(saved?.items.map((item) => [item.id, item.facts]));

  return saved
    ? {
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
  goal: Pick<Goal, "id">,
  savedPlan?: SavedPlan | null,
  path?: readonly PathItem[],
) {
  if (savedPlan !== undefined) {
    return fromSavedPlan(savedPlan, path);
  }

  const plan = await db.query.plans.findFirst({
    columns: { graph: true, settings: true },
    where: { goalId: goal.id },
    with: {
      items: {
        ...itemSelect,
        orderBy: { position: "asc" },
        where: { kind: { in: [...LEARN_KINDS] }, status: { ne: "skipped" } },
      },
    },
  });

  return plan && { ...plan, items: plan.items.map(toSyllabusItem) };
}

export async function loadSyllabusMembership(goal: Pick<Goal, "id" | "kind">) {
  const plan = await readSyllabusPlan(goal);

  if (!plan) {
    return null;
  }

  const settings = parsePlanSettings(plan.settings);

  return {
    items: plan.items,
    skills: toSkills({ goal, graph: parsePlanGraph(plan.graph), settings }),
    skippedAreas: settings.skippedAreas,
  };
}

/** Returns null without a plan; GET callers should share their already-read blueprint and saved plan. */
export async function loadSyllabusInput(
  goal: Pick<
    Goal,
    "createdAt" | "examBlueprintId" | "id" | "kind" | "language" | "targetDate" | "userId"
  > &
    Partial<Pick<Goal, "details" | "timezone">>,
  {
    blueprint,
    path,
    readClaims,
    savedPlan,
  }: {
    blueprint?: LearnerExamBlueprint | null | Promise<LearnerExamBlueprint | null>;
    path?: readonly PathItem[];
    readClaims?: (skillIds: readonly string[]) => Promise<ClaimEvent[]>;
    savedPlan?: SavedPlan | null;
  } = {},
): Promise<SyllabusInput | null> {
  const blueprintRead =
    blueprint === undefined && goal.kind === "exam"
      ? loadLearnerBlueprint(goal)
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
  const from: LibrarySource = savedPlan === undefined ? db : "shared";
  const picks = readExamPicks(plan.settings);

  const [items, areaCourses, chapterTitles, claimEvents, prerequisites, notice, writtenPractice] =
    await Promise.all([
      withSkills({ from, graphSkillIds, items: plan.items }).then((withOwn) =>
        withTestedOutSkills({ graphSkillIds, items: withOwn }),
      ),
      loadAreaCourses(graph, from),
      loadChapterTitles(plan.items, from),
      readClaims
        ? readClaims([...graphSkillIds])
        : loadClaimEvents({ goalId: goal.id, skillIds: [...graphSkillIds], userId: goal.userId }),
      readSkillPrerequisiteMap([...graphSkillIds], from),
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
    skills: toSkills({ goal, graph, settings }),
    skippedAreas: settings.skippedAreas,
    skippedBaseIds,
    writtenPractice,
  };
}

/** Returns no labels with fewer than two subjects. */
export async function loadSkillSubjects(
  goal: Pick<Goal, "examBlueprintId" | "id" | "kind" | "language">,
): Promise<Map<string, string>> {
  const [plan, notice] = await Promise.all([
    db.query.plans.findFirst({ columns: { graph: true }, where: { goalId: goal.id } }),
    loadNotice(goal),
  ]);

  const graph = parsePlanGraph(plan?.graph);

  if (graph.skills.length === 0) {
    return new Map();
  }

  return getSkillSubjects({
    areaCourses: await loadAreaCourses(graph),
    notice,
    skills: toSkills({ goal, graph }).filter((skill) => !skill.extra),
  });
}
