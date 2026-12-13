import { type CollectionGlasses } from "./collection-contract";

const NEAR_TARGET_SHARE = 0.8;

const FIRST_USE = [
  "diamond",
  "flipUp",
  "shutter",
  "hexagon",
  "heart",
  "star",
  "aviator",
  "monocle",
  "halfMoon",
  "goggles",
] as const;

function share(pair: CollectionGlasses): number {
  return pair.current !== undefined && pair.target ? pair.current / pair.target : -1;
}

export function getNextGlasses({
  actionable,
  glasses,
}: {
  actionable: ReadonlySet<CollectionGlasses["glasses"]>;
  glasses: readonly CollectionGlasses[];
}): CollectionGlasses["glasses"] | null {
  const candidates = glasses.filter(
    (pair) => !pair.owned && pair.opens && actionable.has(pair.glasses),
  );

  const counted = candidates
    .filter((pair) => share(pair) >= 0)
    .toSorted((a, b) => share(b) - share(a));

  return (
    counted.find((pair) => share(pair) >= NEAR_TARGET_SHARE)?.glasses ??
    FIRST_USE.find((key) => candidates.some((pair) => pair.glasses === key)) ??
    counted[0]?.glasses ??
    null
  );
}
