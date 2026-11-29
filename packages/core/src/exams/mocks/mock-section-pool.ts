import { apportion } from "@zoonk/utils/apportion";
import { normalizeString } from "@zoonk/utils/string";
import { type BlueprintSection } from "./mock-day-sections";
import { type MockCandidate } from "./mock-plan";
import { orderNewFirst } from "./mock-reuse";
import { type AreaSections, isSectionArea } from "./mock-section-areas";
import { type Unit, toUnits } from "./mock-sets";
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

/** A set is asked whole or not at all, so a share cut through one would come up short. */
function fillShare({ quota, units }: { quota: number; units: readonly Unit[] }): MockCandidate[] {
  let left = quota;

  return units.flatMap((unit) => {
    if (unit.length > left) {
      return [];
    }

    left -= unit.length;
    return [...unit];
  });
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

  const unitsByShare = Map.groupBy(toUnits(pool), ([lead]) =>
    lead ? (findShare({ candidate: lead, shares: subjectShares }) ?? null) : null,
  );

  const first = shares.flatMap((share) =>
    fillShare({ quota: quotas.get(share) ?? 0, units: unitsByShare.get(share) ?? [] }),
  );

  const picked = new Set(first.map((candidate) => candidate.itemId));
  const others = (unitsByShare.get(null) ?? []).flat();

  return [
    ...first,
    ...(counted ? others : pool.filter((candidate) => !picked.has(candidate.itemId))),
  ];
}
