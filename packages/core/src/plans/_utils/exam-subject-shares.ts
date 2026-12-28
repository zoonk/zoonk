import { followsNotice, matchAreasToSubjects } from "../../exams/_utils/match-areas";
import { getSubjectShareFallback } from "../../exams/_utils/subject-share-fallback";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { listSubjectPlaces } from "../../library/exams/subject-places";
import { listPlanShares } from "../../library/exams/subject-shares";
import { getSkillArea } from "../path/graph-areas";
import { type PlanGraph } from "../path/plan-state";

const MIN_STATED_SHARE = 1 / 2;

export type ExamSubjectShare = { areas: string[]; share: number };

/** `valued`: the notice gives its points or questions. */
type SubjectShare = ExamSubjectShare & { stated: boolean; valued: boolean };

export function getExamSubjectShares({
  graph,
  structure,
}: {
  graph: PlanGraph;
  structure: ExamStructure;
}): ExamSubjectShare[] | null {
  return (
    matchSubjectShares({ graph, structure })?.map(({ areas, share }) => ({ areas, share })) ?? null
  );
}

export function getAreaShares({
  graph,
  structure,
}: {
  graph: PlanGraph;
  structure: ExamStructure;
}): Map<string, number> | null {
  const subjects = matchSubjectShares({ graph, structure });
  const stated = subjects?.filter((subject) => subject.stated).length ?? 0;

  if (!subjects || subjects.length === 0 || stated < subjects.length * MIN_STATED_SHARE) {
    return null;
  }

  return new Map(
    subjects.flatMap((subject) =>
      subject.areas.map((area) => [area, subject.share / subject.areas.length] as const),
    ),
  );
}

/**
 * The areas of an exam whose notice says what most subjects count, by a share, by points or by
 * questions, even when those don't add up into shares. Null when it says little, as for a class
 * test, whose areas are often steps of one subject.
 */
export function getScoredAreas(input: {
  graph: PlanGraph;
  structure: ExamStructure;
}): Set<string> | null {
  const subjects = matchSubjectShares(input) ?? [];
  const scored = subjects.filter((subject) => subject.stated || subject.valued).length;

  return subjects.length > 0 && scored >= subjects.length * MIN_STATED_SHARE
    ? new Set(subjects.flatMap((subject) => subject.areas))
    : null;
}

export type AreaShare = { area: string; share: number };

export function getSkillAreaShares({
  graph,
  structure,
}: {
  graph: PlanGraph;
  structure: ExamStructure | null;
}): Map<string, AreaShare> | null {
  const shares = structure ? getAreaShares({ graph, structure }) : null;

  if (!shares) {
    return null;
  }

  return new Map(
    graph.skills.flatMap((skill) => {
      const area = getSkillArea(skill);
      const share = shares.get(area);

      return share === undefined ? [] : [[skill.skillId, { area, share }] as const];
    }),
  );
}

function matchSubjectShares({
  graph,
  structure,
}: {
  graph: PlanGraph;
  structure: ExamStructure;
}): SubjectShare[] | null {
  const areas = [...new Set(graph.skills.map((skill) => getSkillArea(skill)))].filter(
    (area) => area.length > 0,
  );

  const matches = matchAreasToSubjects({ areas, subjects: structure.subjects });

  if (!followsNotice({ areas, matches })) {
    return null;
  }

  const shares = listPlanShares(structure);
  const fallback = getSubjectShareFallback(shares);

  return structure.subjects
    .map((subject, index) => ({
      areas: areas.filter((area) => matches.get(area) === index),
      share: shares[index] ?? fallback,
      stated: shares[index] !== null && shares[index] !== undefined,
      valued: listSubjectPlaces({ structure, subject }).some((place) => place.points !== null),
    }))
    .filter((subject) => subject.areas.length > 0);
}
