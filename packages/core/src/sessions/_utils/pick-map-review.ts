import { type StudyMapRef } from "../map-review-contract";

export type ReviewMapCandidate = {
  ref: StudyMapRef;
  saved: boolean;
  studied: boolean;
  skillIds: readonly string[];
  order: number;
};

type SkillWeight = { weight: number | null; lessons: number };

const SUGGESTED_MAPS = 10;

function comparePlace(first: ReviewMapCandidate, second: ReviewMapCandidate): number {
  return (
    first.order - second.order ||
    (first.ref.lessonId ?? first.ref.chapterId).localeCompare(
      second.ref.lessonId ?? second.ref.chapterId,
    )
  );
}

function scoreMap({
  candidate,
  covered,
  weights,
}: {
  candidate: ReviewMapCandidate;
  covered: ReadonlySet<string>;
  weights: ReadonlyMap<string, SkillWeight>;
}) {
  const skills = [...new Set(candidate.skillIds)].map((id) => ({
    covered: covered.has(id),
    ...(weights.get(id) ?? { lessons: 1, weight: null }),
  }));

  return {
    candidate,
    mass: skills.reduce(
      (sum, skill) =>
        skill.covered
          ? sum
          : sum + (skill.weight ?? 1) * (candidate.ref.lessonId ? 1 : skill.lessons),
      0,
    ),
    topWeight: Math.max(0, ...skills.map((skill) => skill.weight ?? 1)),
  };
}

export function pickMapReview({
  candidates,
  weights,
}: {
  candidates: readonly ReviewMapCandidate[];
  weights: ReadonlyMap<string, SkillWeight>;
}): StudyMapRef[] {
  const ordered = candidates.toSorted(comparePlace);
  const saved = ordered.filter((candidate) => candidate.saved);

  if (saved.length > 0) {
    return saved.map((candidate) => candidate.ref);
  }

  if (![...weights.values()].some((skill) => skill.weight !== null)) {
    const studied = Map.groupBy(
      ordered.filter((candidate) => candidate.studied),
      (candidate) => candidate.ref.chapterId,
    );

    const first = new Set([...studied.values()].flatMap((maps) => maps[0] ?? []));

    const prioritized = [
      ...first,
      ...ordered.filter((candidate) => candidate.studied && !first.has(candidate)),
      ...ordered.filter((candidate) => !candidate.studied),
    ];

    return prioritized.slice(0, SUGGESTED_MAPS).map((candidate) => candidate.ref);
  }

  const picked = new Set<ReviewMapCandidate>();
  const covered = new Set<string>();

  while (picked.size < Math.min(ordered.length, SUGGESTED_MAPS)) {
    const [next] = ordered
      .filter((candidate) => !picked.has(candidate))
      .map((candidate) => scoreMap({ candidate, covered, weights }))
      .toSorted(
        (first, second) =>
          Number(second.candidate.studied) - Number(first.candidate.studied) ||
          second.mass - first.mass ||
          second.topWeight - first.topWeight ||
          Number(Boolean(first.candidate.ref.lessonId)) -
            Number(Boolean(second.candidate.ref.lessonId)) ||
          comparePlace(first.candidate, second.candidate),
      );

    if (next) {
      picked.add(next.candidate);

      for (const skillId of next.candidate.skillIds) {
        covered.add(skillId);
      }
    }
  }

  return [...picked].map((candidate) => candidate.ref);
}
