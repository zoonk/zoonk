import { type ExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { settleNoticeAreas } from "../../curriculum/settle-notice-areas";

const GROUPS = ["skills", "optionSkills", "extraSkills"] as const;

function storedSkills(graph: Record<string, unknown>) {
  return GROUPS.flatMap((group) => {
    const entries = graph[group];

    return Array.isArray(entries)
      ? entries.flatMap((skill: unknown, index) => {
          if (
            !isJsonObject(skill) ||
            typeof skill.skillId !== "string" ||
            typeof skill.name !== "string"
          ) {
            return [];
          }

          return [
            {
              area: typeof skill.area === "string" ? skill.area : null,
              group,
              index,
              key: skill.skillId,
              name: skill.name,
              outcome: skill.outcome === true,
              topics: Array.isArray(skill.topics)
                ? skill.topics.filter(
                    (topic: unknown): topic is string => typeof topic === "string",
                  )
                : [],
            },
          ];
        })
      : [];
  });
}

export async function settleStoredAreas(
  tx: TransactionClient,
  { before, graph, outline }: { before: unknown; graph: unknown; outline: ExamOutline },
) {
  if (!isJsonObject(graph) || !isJsonObject(before) || outline.subjects.length === 0) {
    return graph;
  }

  const entries = storedSkills(graph);

  if (entries.every((skill) => outline.subjects.some((subject) => subject.name === skill.area))) {
    return graph;
  }

  const ids = entries.map((skill) => skill.key);

  const edges = await tx.skillPrerequisite.findMany({
    where: { prerequisiteId: { in: ids }, skillId: { in: ids } },
  });

  const prerequisites = Map.groupBy(edges, (edge) => edge.skillId);

  const skills = entries.map((skill) => ({
    ...skill,
    prerequisites: prerequisites.get(skill.key)?.map((edge) => edge.prerequisiteId) ?? [],
  }));

  const settled = settleNoticeAreas({ before: storedSkills(before), outline, skills });
  const result = { ...graph };

  for (const group of GROUPS) {
    const items = graph[group];

    if (Array.isArray(items)) {
      const rows = [...items];

      for (const skill of settled.filter((row) => row.group === group)) {
        const row = rows[skill.index];

        if (skill.area && isJsonObject(row) && skill.area !== row.area) {
          rows[skill.index] = { ...row, area: skill.area };
        }
      }

      result[group] = rows;
    }
  }

  return result;
}
