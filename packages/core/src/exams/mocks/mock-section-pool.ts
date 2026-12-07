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

function findShares({
  candidate,
  byName,
}: {
  candidate: MockCandidate;
  byName: ReadonlyMap<string, SubjectShare[]>;
}): readonly SubjectShare[] {
  if (candidate.area === null) {
    return [];
  }

  return (
    byName.get(normalizeString(candidate.area)) ??
    [...byName.values()].find(
      ([share]) => share && isSubjectArea({ candidate, name: share.name }),
    ) ??
    []
  );
}

type Placed = { candidate: MockCandidate; share: SubjectShare | null };

function toPlacement(placed: readonly Placed[]) {
  return {
    itemParts: new Map(
      placed.flatMap(({ candidate, share }) =>
        share?.group ? [[candidate.itemId, share.group] as const] : [],
      ),
    ),
    pool: placed.map(({ candidate }) => candidate),
  };
}

function placeUnit({
  left,
  sharesOf,
  unit,
}: {
  left: ReadonlyMap<SubjectShare | null, number>;
  sharesOf: (candidate: MockCandidate) => readonly (SubjectShare | null)[];
  unit: Unit;
}): Placed[] {
  const placed: Placed[] = [];
  const used = new Map<SubjectShare | null, number>();

  for (const candidate of unit) {
    const share = sharesOf(candidate).find((row) => (left.get(row) ?? 0) > (used.get(row) ?? 0));

    if (share === undefined) {
      return [];
    }

    used.set(share, (used.get(share) ?? 0) + 1);
    placed.push({ candidate, share });
  }

  return placed;
}

function fillShares({
  quotas,
  sharesOf,
  units,
}: {
  quotas: ReadonlyMap<SubjectShare | null, number>;
  sharesOf: (candidate: MockCandidate) => readonly (SubjectShare | null)[];
  units: readonly Unit[];
}): Placed[][] {
  const left = new Map(quotas);

  return units.flatMap((unit) => {
    const placed = placeUnit({ left, sharesOf, unit });

    for (const { share } of placed) {
      left.set(share, (left.get(share) ?? 0) - 1);
    }

    return placed.length > 0 ? [placed] : [];
  });
}

export function orderBySubjectShares({
  eligible,
  pool,
  portion,
  subjectShares,
  wanted,
}: {
  eligible: ReadonlySet<SubjectShare>;
  pool: readonly MockCandidate[];
  portion: number;
  subjectShares: readonly SubjectShare[];
  wanted: number;
}): { itemParts: ReadonlyMap<string, string>; pool: MockCandidate[] } {
  const byName = Map.groupBy(subjectShares, (share) => normalizeString(share.name));

  const byArea = new Map<string | null, readonly (SubjectShare | null)[]>(
    [...Map.groupBy(pool, ({ area }) => area)].map(([area, [candidate]]) => {
      const rows = candidate ? findShares({ byName, candidate }) : [];
      return [area, rows.length > 0 ? rows.filter((share) => eligible.has(share)) : [null]];
    }),
  );

  const sharesOf = (candidate: MockCandidate) => byArea.get(candidate.area) ?? [];
  const available = new Set([...byArea.values()].flat());
  const shares = subjectShares.filter((share) => available.has(share));
  const counted = shares.length > 0 && shares.every((share) => !share.even);

  const fallback = (candidate: MockCandidate) => {
    const [first, ...others] = sharesOf(candidate);
    return { candidate, share: others.length === 0 ? (first ?? null) : null };
  };

  if (shares.length < 2 && !counted) {
    return toPlacement(
      pool
        .filter((candidate) => sharesOf(candidate).length > 0)
        .map((candidate) => fallback(candidate)),
    );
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
    sharesOf,
    units: toUnits(pool),
  });

  const byLead = Map.groupBy(taken, ([lead]) => lead?.share ?? null);
  const first = [...shares, null].flatMap((share) => byLead.get(share) ?? []).flat();
  const picked = new Set(first.map(({ candidate }) => candidate.itemId));

  const rest = pool.filter(
    (candidate) =>
      !picked.has(candidate.itemId) &&
      (counted ? sharesOf(candidate).includes(null) : sharesOf(candidate).length > 0),
  );

  return toPlacement([...first, ...rest.map((candidate) => fallback(candidate))]);
}

export function recordSeatedParts({
  assignments,
  itemParts,
  reserved,
}: {
  assignments: ReadonlyMap<string, string>;
  itemParts: Map<string, string>;
  reserved: readonly string[];
}): void {
  for (const itemId of reserved) {
    const part = assignments.get(itemId);

    if (part) {
      itemParts.set(itemId, part);
    }
  }
}
