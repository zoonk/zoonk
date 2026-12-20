import { type checkCoverage } from "@zoonk/ai/tasks/curriculum/coverage-check";
import {
  type ExamOutline,
  canBuildOn,
  findUncoveredTopics,
  isWrittenTestSubject,
} from "@zoonk/ai/tasks/curriculum/exam-outline";
import { matchNoticeAreas } from "../../exams/_utils/match-areas";
import { type PlannedSkillGraph } from "./goal-plan-graph";
import { insertGraphSkills, toFreeKeys } from "./insert-graph-skills";
import { settleGraph } from "./settle-exam-graph";
import { estimateTopicLessons, toTopicSkillName } from "./uncovered-topic-skill";

type Coverage = Awaited<ReturnType<typeof checkCoverage>>["data"];

type MissingSkill = Pick<
  Coverage["missing"][number],
  | "area"
  | "course"
  | "description"
  | "estimatedLessons"
  | "examWeight"
  | "name"
  | "prerequisites"
  | "topics"
>;

type GraphSkill = PlannedSkillGraph["skills"][number];

const DEFAULT_TOPIC_WEIGHT = 3;

function getTopicOrder({
  outline,
  skill,
}: {
  outline?: ExamOutline;
  skill: { area: string | null; topics: readonly string[] };
}): number {
  const topics = outline?.subjects.find((subject) => subject.name === skill.area)?.topics ?? [];

  const positions = skill.topics
    .map((topic) => topics.indexOf(topic))
    .filter((index) => index >= 0);

  return positions.length > 0 ? Math.min(...positions) : Infinity;
}

function findFirstRunEnd({ area, graph }: { area: string; graph: PlannedSkillGraph }): number {
  const start = graph.skills.findIndex((skill) => skill.area === area);
  const end = graph.skills.findIndex((skill, index) => index > start && skill.area !== area);

  if (start === -1) {
    return -1;
  }

  return end === -1 ? graph.skills.length - 1 : end - 1;
}

function findEarlierSubjectEnd({
  area,
  graph,
  outline,
}: {
  area: string | null | undefined;
  graph: PlannedSkillGraph;
  outline?: ExamOutline;
}): number {
  const subjects = outline?.subjects ?? [];
  const position = subjects.findIndex((subject) => subject.name === area);

  const ends = subjects
    .slice(0, Math.max(0, position))
    .map((subject) => findFirstRunEnd({ area: subject.name, graph }));

  return ends.findLast((index) => index >= 0) ?? -1;
}

/**
 * A reference's topic that names nothing it builds on fills a gap the graph's own course left, so
 * it comes after that course's skills and before the outcome work that closes the path: at the
 * start, an academic syllabus's topic would open a path ahead of what the learner came for.
 */
function findCourseEnd({
  course,
  graph,
}: {
  course: string | undefined;
  graph: PlannedSkillGraph;
}): number {
  const taught = graph.skills.findLastIndex((skill) => skill.course === course && !skill.outcome);
  return taught === -1 ? graph.skills.findLastIndex((skill) => !skill.outcome) : taught;
}

function findAfter({
  graph,
  missing,
  outline,
  prerequisites,
}: {
  graph: PlannedSkillGraph;
  missing: MissingSkill;
  outline?: ExamOutline;
  prerequisites: readonly GraphSkill[];
}): number {
  const last = prerequisites.at(-1);

  if (last) {
    return graph.skills.indexOf(last);
  }

  if (!outline) {
    return findCourseEnd({ course: missing.course, graph });
  }

  const order = getTopicOrder({ outline, skill: missing });

  const subject = graph.skills.flatMap((skill, index) =>
    skill.area === missing.area ? [index] : [],
  );

  const earlier = subject.filter((index) => {
    const skill = graph.skills[index];
    return skill !== undefined && getTopicOrder({ outline, skill }) < order;
  });

  if (subject[0] === undefined) {
    return findEarlierSubjectEnd({ area: missing.area, graph, outline });
  }

  return earlier.at(-1) ?? subject[0] - 1;
}

function toGraphSkill({
  graph,
  key,
  missing,
  outline,
  unplaced,
}: {
  graph: PlannedSkillGraph;
  key: string;
  missing: MissingSkill;
  outline?: ExamOutline;
  unplaced: boolean;
}): { after: number; skill: GraphSkill } {
  const prerequisites = graph.skills.filter(
    (skill) =>
      missing.prerequisites.includes(skill.key) &&
      (!outline ||
        canBuildOn({ area: missing.area ?? "", outline, prerequisiteArea: skill.area ?? "" })),
  );

  // A topic no skill and no check placed says nothing of what it builds on, so it never leads
  // its subject: it comes after the subject's skills, in its last phase.
  const subject = unplaced ? graph.skills.filter((skill) => skill.area === missing.area) : [];
  const last = subject.at(-1);

  const after = last
    ? graph.skills.indexOf(last)
    : findAfter({ graph, missing, outline, prerequisites });

  const neighbor = graph.skills[after] ?? graph.skills[after + 1];
  const phases = prerequisites.length > 0 ? prerequisites : [neighbor];

  // A subject can combine disciplines, so the neighbor's course is only a fallback.
  const named = graph.courses.find((course) => course.key === missing.course);

  return {
    after,
    skill: {
      area: missing.area ?? neighbor?.area ?? "",
      course: named?.key ?? neighbor?.course ?? graph.courses[0]?.key ?? "",
      description: missing.description,
      estimatedLessons: missing.estimatedLessons,
      examWeight: missing.examWeight,
      key,
      level: neighbor?.level ?? "beginner",
      name: missing.name,
      ...(unplaced && { namedFromTopic: true }),
      ...(isWrittenTestArea({ area: missing.area, outline }) && { outcome: true }),
      phase: Math.max(1, ...[...phases, ...subject].map((skill) => skill?.phase ?? 1)),
      prerequisites: prerequisites.map((skill) => skill.key),
      topics: missing.topics,
    },
  };
}

function isWrittenTestArea({
  area,
  outline,
}: {
  area: string | null | undefined;
  outline?: ExamOutline;
}): boolean {
  if (!area || !outline) {
    return false;
  }

  const { named, parts } = matchNoticeAreas({ areas: [area], subjects: outline.subjects });
  const subject = outline.subjects[named.get(area) ?? -1];
  return parts.has(area) || Boolean(subject && isWrittenTestSubject(subject));
}

function addCoverageSkills({
  graph,
  missing,
  outline,
  unplaced = false,
}: {
  graph: PlannedSkillGraph;
  missing: readonly MissingSkill[];
  outline?: ExamOutline;
  unplaced?: boolean;
}): PlannedSkillGraph {
  if (missing.length === 0) {
    return graph;
  }

  const keys = toFreeKeys({ count: missing.length, graph, prefix: "coverage" });

  const additions = missing.map((item, index) =>
    toGraphSkill({
      graph,
      key: keys[index] ?? `coverage-${index + 1}`,
      missing: item,
      outline,
      unplaced,
    }),
  );

  return insertGraphSkills({ additions, graph });
}

function reweightExamSkills({
  examWeights,
  graph,
}: {
  examWeights: readonly Coverage["examWeights"][number][];
  graph: PlannedSkillGraph;
}): PlannedSkillGraph {
  if (examWeights.length === 0) {
    return graph;
  }

  const weights = new Map(examWeights.map((change) => [change.key, change.examWeight]));

  return {
    ...graph,
    skills: graph.skills.map((skill) => ({
      ...skill,
      examWeight: weights.get(skill.key) ?? skill.examWeight,
    })),
  };
}

function placeExamSkills({
  graph,
  outline,
  placements,
}: {
  graph: PlannedSkillGraph;
  outline?: ExamOutline;
  placements: readonly Coverage["placements"][number][];
}): PlannedSkillGraph {
  if (placements.length === 0) {
    return graph;
  }

  const places = new Map(placements.map((placement) => [placement.key, placement]));

  return {
    ...graph,
    skills: graph.skills.map((skill) => {
      const place = places.get(skill.key);

      return place && !skill.subject
        ? {
            ...skill,
            area: place.area,
            topics: place.topics,
            topicsUnknown: false,
            ...(isWrittenTestArea({ area: place.area, outline }) && { outcome: true }),
          }
        : skill;
    }),
  };
}

function getSubjectWeight({ graph, subject }: { graph: PlannedSkillGraph; subject: string }) {
  const weights = graph.skills.flatMap((skill) =>
    skill.area === subject && skill.examWeight !== null ? [skill.examWeight] : [],
  );

  return weights.length === 0
    ? DEFAULT_TOPIC_WEIGHT
    : Math.round(weights.reduce((total, weight) => total + weight, 0) / weights.length);
}

function coverRemainingTopics({
  graph,
  outline,
  sized,
}: {
  graph: PlannedSkillGraph;
  outline: ExamOutline;
  sized: PlannedSkillGraph;
}): PlannedSkillGraph {
  const uncovered = findUncoveredTopics({ outline, skills: graph.skills });
  const estimate = estimateTopicLessons(sized.skills);

  return addCoverageSkills({
    graph,
    missing: uncovered.map(({ subject, topic }) => ({
      area: subject,
      description: topic,
      estimatedLessons: estimate(subject) ?? 1,
      examWeight: getSubjectWeight({ graph, subject }),
      name: toTopicSkillName(topic),
      prerequisites: [],
      topics: [topic],
    })),
    outline,
    unplaced: true,
  });
}

export function applyGraphCoverage({
  coverage,
  graph,
  outline,
}: {
  coverage: Coverage;
  graph: PlannedSkillGraph;
  outline?: ExamOutline;
}): { changed: boolean; graph: PlannedSkillGraph } {
  const { examWeights, missing, placements } = coverage;

  const placed = placeExamSkills({
    graph: reweightExamSkills({ examWeights, graph }),
    outline,
    placements,
  });

  const checked = addCoverageSkills({ graph: placed, missing, outline });

  const covered = outline
    ? settleGraph({
        before: graph,
        graph: coverRemainingTopics({ graph: checked, outline, sized: placed }),
        outline,
      })
    : checked;

  const moved = examWeights.length > 0 || missing.length > 0 || placements.length > 0;

  return { changed: moved || covered !== checked, graph: covered };
}
