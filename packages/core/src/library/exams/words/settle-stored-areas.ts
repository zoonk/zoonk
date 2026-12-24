import { type ExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { type TransactionClient, and, executeSql, sql } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { settleNoticeAreas } from "../../curriculum/settle-notice-areas";

const GROUPS = ["skills", "optionSkills", "extraSkills"] as const;

export function storedSkills(graph: Record<string, unknown>) {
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

function mostCommon(names: readonly string[]): string | undefined {
  const counts = Map.groupBy(names, (name) => name);
  return [...counts].toSorted(([, a], [, b]) => b.length - a.length)[0]?.[0];
}

/**
 * The areas a settle left without a skill, each by the area that now holds most of its skills, so
 * what a plan's settings say about an area follows its skills.
 */
export function listSettledAreaNames({
  after,
  before,
}: {
  after: unknown;
  before: unknown;
}): Map<string, string> {
  if (!isJsonObject(after) || !isJsonObject(before)) {
    return new Map();
  }

  const settled = storedSkills(after);
  const areaOf = new Map(settled.map((skill) => [`${skill.group}:${skill.key}`, skill.area]));
  const kept = new Set(settled.map((skill) => skill.area));

  const moves = Map.groupBy(
    storedSkills(before).flatMap(({ area, group, key }) => {
      const next = areaOf.get(`${group}:${key}`);
      return area && next && !kept.has(area) ? [{ area, next }] : [];
    }),
    (move) => move.area,
  );

  return new Map(
    [...moves].flatMap(([area, list]) => {
      const next = mostCommon(list.map((move) => move.next));
      return next ? [[area, next] as const] : [];
    }),
  );
}

export async function renameLessonSubjects(
  tx: TransactionClient,
  planId: string,
  areas: ReadonlyMap<string, string>,
) {
  if (areas.size === 0) {
    return;
  }

  await executeSql(
    sql`
    UPDATE plan_items AS item
    SET facts = jsonb_set(item.facts, '{subject,area}', to_jsonb(renamed.name)), updated_at = now()
    FROM unnest(${[...areas.keys()]}::text[], ${[...areas.values()]}::text[]) AS renamed(old, name)
    WHERE item.plan_id = ${planId}::uuid AND item.facts #>> '{subject,area}' = renamed.old AND renamed.old <> renamed.name
  `,
    tx,
  );
}

export async function settleStoredAreas(
  tx: TransactionClient,
  {
    before,
    graph,
    outline,
    placements,
  }: {
    before: unknown;
    graph: unknown;
    outline: ExamOutline;
    placements?: readonly { key: string; area: string; topics: string[] }[];
  },
) {
  if (!isJsonObject(graph) || !isJsonObject(before) || outline.subjects.length === 0) {
    return graph;
  }

  const entries = storedSkills(graph);

  if (entries.every((skill) => outline.subjects.some((subject) => subject.name === skill.area))) {
    return graph;
  }

  const ids = entries.map((skill) => skill.key);

  const edges = await tx.orm.public.SkillPrerequisite.where((row) =>
    and(row.prerequisiteId.in(ids), row.skillId.in(ids)),
  ).all();

  const prerequisites = Map.groupBy(edges, (edge) => edge.skillId);

  const places = new Map(placements?.map((place) => [place.key, place]));

  const skills = entries.map((skill) => ({
    ...skill,
    ...places.get(skill.key),
    prerequisites: prerequisites.get(skill.key)?.map((edge) => edge.prerequisiteId) ?? [],
  }));

  const settled = settleNoticeAreas({
    before: storedSkills(before),
    keepUnplaced: placements === undefined,
    outline,
    skills,
  });

  const result = { ...graph };

  for (const group of GROUPS) {
    const items = graph[group];

    if (Array.isArray(items)) {
      const kept = new Map(
        settled.filter((row) => row.group === group).map((skill) => [skill.index, skill]),
      );

      const known = new Set(
        entries.filter((row) => row.group === group).map((skill) => skill.index),
      );

      result[group] = items.flatMap((row, index) => {
        if (!known.has(index)) {
          return [row];
        }

        const skill = kept.get(index);

        if (!skill || !isJsonObject(row)) {
          return [];
        }

        return [
          { ...row, area: skill.area, ...(places.has(skill.key) && { topics: skill.topics }) },
        ];
      });
    }
  }

  return result;
}
