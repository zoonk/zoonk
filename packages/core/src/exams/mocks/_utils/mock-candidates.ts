import "server-only";
import {
  type Goal,
  type ItemFormat,
  type Plan,
  type PlanItem,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { readDatabaseFacts } from "../../../_utils/read-database-facts";
import { GRADABLE_ITEM_FORMATS } from "../../../learner/_utils/choice-items";
import { getLessonSkillRows, toIdKey } from "../../../library/_utils/shared-rows";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import { fitsExamChoice, getExamChoiceFormats } from "../../../library/exams/exam-choice-format";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { getItemFormatKey, getMockFormatMix } from "../mock-format-mix";
import { type MockCandidate } from "../mock-plan";
import { unavailableMockUse } from "./mock-item-uses";

type AreaPlanItem = Pick<PlanItem, "chapterId" | "lessonId" | "skillId">;

function getLessonAreas({
  graphAreas,
  items,
}: {
  graphAreas: ReadonlyMap<string, string>;
  items: readonly AreaPlanItem[];
}): Map<string, string> {
  const areaOf = (item: AreaPlanItem) => (item.skillId ? graphAreas.get(item.skillId) : undefined);

  const chapterAreas = new Map(
    items.flatMap((item) => {
      const area = areaOf(item);
      return item.chapterId && area ? [[item.chapterId, area] as const] : [];
    }),
  );

  return new Map(
    items.flatMap((item) => {
      const area = areaOf(item) ?? (item.chapterId ? chapterAreas.get(item.chapterId) : undefined);
      return item.lessonId && area ? [[item.lessonId, area] as const] : [];
    }),
  );
}

async function loadAreaLessonSkills({
  client,
  known,
  lessonIds,
}: {
  client: TransactionClient;
  known?: { items: Pick<PlanItem, "lessonId">[] };
  lessonIds: readonly string[];
}) {
  if (known) {
    const wanted = new Set(lessonIds);
    const rows = await getLessonSkillRows(toIdKey(known.items.map((item) => item.lessonId)));
    return rows.filter((row) => wanted.has(row.lessonId));
  }

  return client.lessonSkill.findMany({
    orderBy: { createdAt: "asc" },
    select: { lessonId: true, skillId: true },
    where: { lessonId: { in: [...lessonIds] } },
  });
}

export async function loadExamPlanAreas(
  goalId: string,
  known?: Pick<Plan, "graph"> & { items: Pick<PlanItem, "chapterId" | "lessonId" | "skillId">[] },
  client: TransactionClient = prisma,
) {
  const plan =
    known ??
    (await client.plan.findUnique({
      select: {
        graph: true,
        items: { select: { chapterId: true, lessonId: true, skillId: true } },
      },
      where: { goalId },
    }));

  const graph = parsePlanGraph(plan?.graph);

  const graphAreas = new Map(
    graph.skills.flatMap((skill) => (skill.area ? [[skill.skillId, skill.area] as const] : [])),
  );

  const lessonAreas = getLessonAreas({ graphAreas, items: plan?.items ?? [] });

  const lessonSkills = await loadAreaLessonSkills({
    client,
    known,
    lessonIds: [...lessonAreas.keys()],
  });

  const taughtAreas = lessonSkills.flatMap((row) => {
    const area = lessonAreas.get(row.lessonId);
    return area ? [[row.skillId, area] as const] : [];
  });

  return { areas: new Map([...taughtAreas.toReversed(), ...graphAreas]), graph };
}

export async function loadSkillAreas(
  ...input: Parameters<typeof loadExamPlanAreas>
): Promise<Map<string, string>> {
  const { areas } = await loadExamPlanAreas(...input);
  return areas;
}

function listTypedFormats(structure: ExamStructure | null): ItemFormat[] {
  const kinds = new Set(structure?.formats.map((format) => format.kind));

  return [
    ...(kinds.has("numeric") ? (["numeric"] as const) : []),
    ...(kinds.has("shortAnswer") ? (["typed"] as const) : []),
  ];
}

export function getFormatFilter(typed: readonly ItemFormat[]) {
  return {
    OR: [
      {
        format: { in: [...GRADABLE_ITEM_FORMATS, ...typed.filter((format) => format !== "typed")] },
      },
      ...(typed.includes("typed")
        ? [
            {
              NOT: { content: { equals: [], path: ["acceptedAnswers"] } },
              format: "typed" as const,
            },
          ]
        : []),
    ],
  };
}

export async function loadMockCandidates({
  client = prisma,
  goal,
  itemIds,
  plan,
  skillIds,
  structure = null,
  userId,
  reuse = false,
  now = new Date(),
}: {
  client?: TransactionClient;
  goal: Pick<Goal, "examBlueprintId"> & { id: string | null };
  itemIds: readonly string[] | null;
  plan?: Parameters<typeof loadSkillAreas>[1];
  skillIds: readonly string[];
  structure?: ExamStructure | null;
  userId: string;
  reuse?: boolean;
  now?: Date;
}): Promise<MockCandidate[]> {
  const typed = listTypedFormats(structure);
  const mix = getMockFormatMix(structure);
  const choices = getExamChoiceFormats(structure);

  const blocked = itemIds ? null : await unavailableMockUse(client, userId, reuse, now);

  const [items, areas] = await readDatabaseFacts(
    client,
    () =>
      client.item.findMany({
        orderBy: { id: "asc" },
        select: {
          content: true,
          difficulty: true,
          format: true,
          id: true,
          mockUses: { select: { spentAt: true }, where: { userId } },
          set: { select: { _count: { select: { items: true } } } },
          setId: true,
          setPosition: true,
          skillId: true,
        },
        where: {
          ...getFormatFilter(typed),
          ...(blocked && { mockUses: { none: blocked } }),
          ...(itemIds
            ? { id: { in: [...itemIds] } }
            : {
                NOT: { set: { is: { kind: "audio" } } },
                examBlueprintId: goal.examBlueprintId,
                mockOnly: true,
                organizationId: null,
                retiredAt: null,
                skillId: { in: [...skillIds] },
              }),
        },
      }),
    () => (goal.id ? loadSkillAreas(goal.id, plan, client) : new Map<string, string>()),
  );

  return items
    .filter((item) => itemIds || typed.includes(item.format) || fitsExamChoice({ choices, item }))
    .map((item) => ({
      answered: Boolean(item.mockUses[0]?.spentAt),
      area: areas.get(item.skillId) ?? null,
      difficulty: item.difficulty,
      format: getItemFormatKey({ item, mix }),
      itemFormat: item.format,
      itemId: item.id,
      lastMockUse: item.mockUses[0]?.spentAt?.getTime(),
      skillId: item.skillId,
      ...(item.set &&
        item.setId && {
          set: { id: item.setId, position: item.setPosition ?? 0, size: item.set._count.items },
        }),
    }));
}
