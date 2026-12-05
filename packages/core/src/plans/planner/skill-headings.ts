import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { getSkillArea } from "./graph-areas";
import { type PlanGraph } from "./plan-state";

/** One heading is the whole subject, so it names no part of it. */
const MIN_HEADINGS = 2;

/**
 * The notice heading each exam skill teaches under, such as História in Ciências Humanas or Direito
 * Penal in Judiciária: the one holding most of its topics, the first on a tie. A skill whose subject
 * has no headings, or whose topics none holds, has none.
 */
export function listSkillHeadings({
  graph,
  structure,
}: {
  graph: PlanGraph;
  structure: {
    subjects: readonly Pick<ExamStructure["subjects"][number], "name" | "topicGroups">[];
  } | null;
}): Map<string, string> {
  const subjects = new Map((structure?.subjects ?? []).map((subject) => [subject.name, subject]));

  return new Map(
    graph.skills.flatMap((skill) => {
      const groups = subjects.get(getSkillArea({ graph, skill }))?.topicGroups ?? [];
      const topics = new Set(skill.topics);

      if (groups.length < MIN_HEADINGS || topics.size === 0) {
        return [];
      }

      const counts = groups.map(
        (group) => group.topics.filter((topic) => topics.has(topic)).length,
      );

      const most = Math.max(...counts);
      const heading = groups[counts.indexOf(most)];

      return heading && most > 0 ? [[skill.skillId, heading.name] as const] : [];
    }),
  );
}
