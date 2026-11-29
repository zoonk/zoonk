import { apportion } from "@zoonk/utils/apportion";
import { normalizeString } from "@zoonk/utils/string";
import { type BlueprintSection } from "./mock-day-sections";
import { type MockCandidate } from "./mock-plan";
import { orderNewFirst } from "./mock-reuse";
import { type AreaSections, isSectionArea } from "./mock-section-areas";
import { takeQuestions } from "./mock-sets";
import { type SubjectShare, isSubjectArea } from "./mock-subject-shares";

export function sectionPool({
  areaSections,
  candidates,
  section,
}: {
  areaSections: AreaSections | null;
  candidates: readonly MockCandidate[];
  section: BlueprintSection;
}): MockCandidate[] {
  return orderNewFirst(
    areaSections
      ? candidates.filter((candidate) => isSectionArea({ areaSections, candidate, section }))
      : candidates,
  );
}

export function getSectionName({
  allSections,
  byArea,
  section,
}: {
  allSections: readonly BlueprintSection[];
  byArea: boolean;
  section: BlueprintSection;
}): string | null {
  return byArea || allSections.length <= 1 ? section.name : null;
}

function findShare({
  candidate,
  shares,
}: {
  candidate: MockCandidate;
  shares: readonly SubjectShare[];
}): SubjectShare | undefined {
  const area = candidate.area === null ? null : normalizeString(candidate.area);

  return (
    shares.find((share) => normalizeString(share.name) === area) ??
    shares.find((share) => isSubjectArea({ candidate, name: share.name }))
  );
}

export function orderBySubjectShares({
  pool,
  portion,
  subjectShares,
  wanted,
}: {
  pool: readonly MockCandidate[];
  portion: number;
  subjectShares: readonly SubjectShare[];
  wanted: number;
}): MockCandidate[] {
  const bySubject = Map.groupBy(
    pool,
    (candidate) => findShare({ candidate, shares: subjectShares }) ?? null,
  );

  const shares = subjectShares.filter((share) => bySubject.has(share));
  const counted = shares.length > 0 && shares.every((share) => !share.even);

  if (shares.length < 2 && !counted) {
    return [...pool];
  }

  const weights = shares.map((share) => share.questions ?? 0);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const size = counted ? Math.min(wanted, Math.round(total * portion)) : wanted;
  const groups = [...Map.groupBy(shares, (share) => share.group ?? share.name).values()];

  const groupCounts = apportion({
    total: size,
    weights: groups.map((group) => group.reduce((sum, share) => sum + (share.questions ?? 0), 0)),
  });

  const quotas = new Map(
    groups.flatMap((group, index) => {
      const counts = apportion({
        total: groupCounts[index] ?? 0,
        weights: group.map((share) => share.questions ?? 0),
      });

      return group.map((share, position) => [share, counts[position] ?? 0] as const);
    }),
  );

  // A set cut at the share's edge would be left out whole, so each share is filled set by set.
  const first = shares.flatMap((share) => {
    const own = bySubject.get(share) ?? [];
    const taken = new Set(takeQuestions({ pool: own, wanted: quotas.get(share) ?? 0 }));
    return own.filter((candidate) => taken.has(candidate.itemId));
  });

  const picked = new Set(first.map((candidate) => candidate.itemId));
  const others = bySubject.get(null) ?? [];

  return [
    ...first,
    ...(counted ? others : pool.filter((candidate) => !picked.has(candidate.itemId))),
  ];
}
