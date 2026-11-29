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

/**
 * A set is asked whole or not at all, so a share cut through one would come up short. A set's
 * questions can belong to different subjects, so each one counts against its own subject's share,
 * or, for a subject the notice doesn't count, against the seats the counted shares leave (`null`).
 */
function fillShares({
  quotas,
  shareOf,
  units,
}: {
  quotas: ReadonlyMap<SubjectShare | null, number>;
  shareOf: (candidate: MockCandidate) => SubjectShare | null;
  units: readonly Unit[];
}): Unit[] {
  const left = new Map(quotas);

  return units.flatMap((unit) => {
    const owners = unit.map((candidate) => shareOf(candidate));

    const fits = [...Map.groupBy(owners, (owner) => owner)].every(
      ([owner, taken]) => (left.get(owner) ?? 0) >= taken.length,
    );

    if (!fits) {
      return [];
    }

    for (const owner of owners) {
      left.set(owner, (left.get(owner) ?? 0) - 1);
    }

    return [unit];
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
  const shareOf = (candidate: MockCandidate) =>
    findShare({ candidate, shares: subjectShares }) ?? null;

  const bySubject = Map.groupBy(pool, shareOf);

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

  const taken = fillShares({
    quotas: new Map<SubjectShare | null, number>([...quotas, [null, wanted - size]]),
    shareOf,
    units: toUnits(pool),
  });

  const byLead = Map.groupBy(taken, ([lead]) => (lead ? shareOf(lead) : null));
  const first = [...shares, null].flatMap((share) => byLead.get(share) ?? []).flat();
  const picked = new Set(first.map((candidate) => candidate.itemId));
  const rest = pool.filter((candidate) => !picked.has(candidate.itemId));

  return [...first, ...(counted ? rest.filter((candidate) => shareOf(candidate) === null) : rest)];
}
