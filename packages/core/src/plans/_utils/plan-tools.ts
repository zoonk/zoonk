import {
  type ExamBlueprint,
  type Goal,
  type PlanItemStatus,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import "server-only";
import { getToolKey, parseChapterTools } from "../../library/chapters/chapter-tools";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import {
  type LearnerBlueprint,
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../library/exams/words/learner-exam";
import { type PlanGraph, type PlanSettings } from "../path/plan-state";
import { type PlanToolView } from "../plan-view-contract";
import { type PlanReadItem } from "./plan-read-projection";

type ToolItem = Pick<PlanReadItem, "chapterId" | "stage" | "status">;

export type PlanTool = {
  chapterIds: string[];
  essential: boolean;
  isPrivate: boolean;
  key: string;
  later: boolean;
  name: string;
};

const LEFT_OUT: ReadonlySet<PlanItemStatus> = new Set(["skipped", "testedOut"]);

function getPlanChapters(items: readonly ToolItem[]) {
  const current = items.find((item) => item.status === "todo")?.stage ?? null;
  const end = items.findLastIndex((item) => item.stage === current);

  const listChapters = (rows: readonly ToolItem[]) =>
    rows.flatMap((item) => (item.chapterId && !LEFT_OUT.has(item.status) ? [item.chapterId] : []));

  const near = new Set(listChapters(items.slice(0, end + 1)));
  const chapterIds = [...new Set(listChapters(items))];

  return { chapterIds, later: new Set(chapterIds.filter((id) => !near.has(id))) };
}

export function usesTools({
  examStructure,
  kind,
}: {
  examStructure: ExamStructure | null;
  kind: Goal["kind"];
}): boolean {
  if (kind !== "exam") {
    return true;
  }

  const formats = examStructure?.formats ?? [];
  return formats.some((format) => format.kind === "practical");
}

export async function goalUsesTools(
  goal: Pick<Goal, "examBlueprintId" | "kind" | "language">,
  known?: LearnerBlueprint<Pick<ExamBlueprint, "structure">> | null,
  db: TransactionClient = prisma,
): Promise<boolean> {
  if (goal.kind !== "exam" || !goal.examBlueprintId) {
    return usesTools({ examStructure: null, kind: goal.kind });
  }

  const blueprint =
    known === undefined
      ? await loadLearnerBlueprint(
          { examBlueprintId: goal.examBlueprintId, language: goal.language },
          db,
        )
      : known;

  return usesTools({ examStructure: readLearnerExamStructure(blueprint), kind: goal.kind });
}

export async function loadPlanTools({
  blueprint,
  goal,
  items,
}: {
  blueprint?: LearnerBlueprint<Pick<ExamBlueprint, "structure">> | null;
  goal: Pick<Goal, "examBlueprintId" | "kind" | "language">;
  items: readonly ToolItem[];
}): Promise<PlanTool[]> {
  if (!(await goalUsesTools(goal, blueprint))) {
    return [];
  }

  const { chapterIds, later } = getPlanChapters(items);

  const chapters = await prisma.chapter.findMany({
    select: { id: true, ownerId: true, tools: true },
    where: { id: { in: chapterIds } },
  });

  const byId = new Map(chapters.map((chapter) => [chapter.id, chapter]));

  const uses = chapterIds.flatMap((chapterId) => {
    const chapter = byId.get(chapterId);

    return parseChapterTools(chapter?.tools).map((tool) => ({
      chapterId,
      isPrivate: chapter?.ownerId !== null,
      key: getToolKey(tool.name),
      tool,
    }));
  });

  const tools = [...new Set(uses.map((use) => use.key))].map((key) => {
    const own = uses.filter((use) => use.key === key);

    return {
      chapterIds: [...new Set(own.map((use) => use.chapterId))],
      essential: own.some((use) => use.tool.essential),
      isPrivate: own.every((use) => use.isPrivate),
      key,
      later: own.every((use) => later.has(use.chapterId)),
      name: own[0]?.tool.name ?? key,
    };
  });

  return tools.toSorted(
    (a, b) => Number(a.later) - Number(b.later) || Number(b.essential) - Number(a.essential),
  );
}

export function toPlanToolViews({
  settings,
  tools,
}: {
  settings: PlanSettings;
  tools: readonly PlanTool[];
}): PlanToolView[] {
  return tools.map((tool) => {
    const chosen = settings.tools.find((choice) => getToolKey(choice.name) === tool.key);

    return {
      choice: chosen?.choice ?? null,
      essential: tool.essential,
      later: tool.later,
      name: tool.name,
      system: chosen?.system ?? null,
    };
  });
}

export async function findToolAnchorSkill({
  chapterIds,
  graph,
}: {
  chapterIds: readonly string[];
  graph: PlanGraph;
}): Promise<string | null> {
  const where = { chapterId: { in: [...chapterIds] } };

  const [lessonSkills, chapterSkills] = await Promise.all([
    prisma.lessonSkill.findMany({
      select: { skillId: true },
      where: { lesson: { chapters: { some: where } } },
    }),
    prisma.chapterSkill.findMany({ select: { skillId: true }, where }),
  ]);

  const taught = new Set([...lessonSkills, ...chapterSkills].map((row) => row.skillId));

  return graph.skills.find((skill) => taught.has(skill.skillId))?.skillId ?? null;
}
