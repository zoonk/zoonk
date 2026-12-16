import { ContentAudience, CourseLevel, type GoalAudienceChoice } from "@zoonk/db/enums";
import { z } from "zod";
import { type GoalSkillGraph } from "./save-goal-skills";

type GraphSkill = GoalSkillGraph["skills"][number];

/** A goal's first skill and the course that teaches it, saved before its graph is written. */
export const goalOpeningSkillSchema = z.object({
  audience: z.enum(ContentAudience).nullable().optional(),
  course: z.object({
    // Older saved openings have no classification, so keep them in their original country scope.
    countrySpecific: z.boolean().default(true),
    id: z.string(),
    key: z.string(),
    practitioner: z.boolean().optional(),
    title: z.string(),
  }),
  skill: z.object({
    area: z.string(),
    description: z.string(),
    estimatedLessons: z.number(),
    id: z.string(),
    key: z.string(),
    level: z.enum(CourseLevel),
    name: z.string(),
  }),
});

export type GoalOpeningSkill = z.infer<typeof goalOpeningSkillSchema>;
export type AudienceOpening = {
  audience: GoalAudienceChoice;
  lessonId: string;
  skill: GoalOpeningSkill;
};

/** The graph with the opening as its start, and the Library ids the opening already saved. */
export type OpeningGraph = {
  courseIdsByKey: Record<string, string>;
  graph: GoalSkillGraph;
  idsByKey: Record<string, string>;
};

/** The skills the opening builds on, in the graph's order, leaving out any that builds on it. */
function listOpeningBases({
  graph,
  key,
  prerequisites,
}: {
  graph: GoalSkillGraph;
  key: string;
  prerequisites: readonly string[];
}): GraphSkill[] {
  const byKey = new Map(graph.skills.map((item) => [item.key, item]));

  const reaches = (from: string, seen = new Set<string>()): boolean =>
    from === key ||
    (!seen.has(from) &&
      (byKey.get(from)?.prerequisites ?? []).some((next) => reaches(next, seen.add(from))));

  const bases = new Set<string>();

  const walk = (keys: readonly string[]) =>
    keys
      .filter((next) => byKey.has(next) && !bases.has(next) && !reaches(next))
      .forEach((next) => {
        bases.add(next);
        walk(byKey.get(next)?.prerequisites ?? []);
      });

  walk(prerequisites);

  return graph.skills.filter((item) => bases.has(item.key));
}

/**
 * The graph was told to start with the opening as given; this holds it to that by its key, so a
 * reworded, moved or missing first skill can't keep the plan from starting at the learner's first
 * lesson. What the opening builds on comes before it, in the first phase, so the plan teaches it
 * before the opening's later lessons.
 */
export function keepOpeningFirst({
  graph,
  opening,
}: {
  graph: GoalSkillGraph;
  opening: GoalOpeningSkill | null;
}): OpeningGraph {
  if (!opening) {
    return { courseIdsByKey: {}, graph, idsByKey: {} };
  }

  const { course, skill } = opening;
  const written = graph.skills.find((item) => item.key === skill.key);

  const bases = listOpeningBases({
    graph,
    key: skill.key,
    prerequisites: written?.prerequisites ?? [],
  });

  const first: GraphSkill = {
    area: written?.area ?? skill.area,
    course: course.key,
    description: skill.description,
    estimatedLessons: written?.estimatedLessons ?? skill.estimatedLessons,
    examWeight: null,
    key: skill.key,
    level: skill.level,
    libraryId: skill.id,
    name: skill.name,
    outcome: false,
    phase: 1,
    prerequisites: (written?.prerequisites ?? []).filter((key) =>
      bases.some((base) => base.key === key),
    ),
    topics: [],
  };

  const courses = graph.courses.some((item) => item.key === course.key)
    ? graph.courses.map((item) =>
        item.key === course.key && Boolean(item.practitioner) !== Boolean(course.practitioner)
          ? { ...item, practitioner: Boolean(course.practitioner) }
          : item,
      )
    : [
        {
          countrySpecific: course.countrySpecific,
          key: course.key,
          levels: [skill.level],
          ...(course.practitioner && { practitioner: true }),
          title: course.title,
        },
        ...graph.courses,
      ];

  return {
    courseIdsByKey: { [course.key]: course.id },
    graph: {
      ...graph,
      courses,
      skills: [
        ...bases.map((base) => ({ ...base, phase: 1 })),
        first,
        ...graph.skills.filter((item) => item.key !== skill.key && !bases.includes(item)),
      ],
    },
    idsByKey: { [skill.key]: skill.id },
  };
}

function findKey(idsByKey: Readonly<Record<string, string>>, id: string): string | undefined {
  return Object.entries(idsByKey).find(([, value]) => value === id)?.[0];
}

/**
 * Puts a goal's first lesson's skill at the front of the goal's own copy of a finished graph, such
 * as a language's, which learners who start elsewhere share as it was stored. A skill the graph
 * has moves and keeps what it teaches; one it lacks joins with its course.
 */
export function openCurriculum<
  Curriculum extends {
    courseIdsByKey: Record<string, string>;
    graph: GoalSkillGraph;
    idsByKey: Record<string, string>;
  },
>({
  curriculum,
  opening,
}: {
  curriculum: Curriculum;
  opening: GoalOpeningSkill | null;
}): Curriculum {
  if (!opening) {
    return curriculum;
  }

  const { courseIdsByKey, graph, idsByKey } = curriculum;
  const courseKey = findKey(courseIdsByKey, opening.course.id) ?? `opening:${opening.course.id}`;
  const skillKey = findKey(idsByKey, opening.skill.id) ?? `opening:${opening.skill.id}`;
  const saved = graph.skills.find((skill) => skill.key === skillKey);

  const opened = keepOpeningFirst({
    graph,
    opening: {
      ...opening,
      course: { ...opening.course, key: courseKey },
      skill: { ...opening.skill, key: skillKey },
    },
  });

  return {
    ...curriculum,
    courseIdsByKey: { ...courseIdsByKey, ...opened.courseIdsByKey },
    graph: {
      ...opened.graph,
      skills: opened.graph.skills.map((skill) =>
        skill.key === skillKey && saved ? { ...saved, course: courseKey, phase: 1 } : skill,
      ),
    },
    idsByKey: { ...idsByKey, ...opened.idsByKey },
  };
}
