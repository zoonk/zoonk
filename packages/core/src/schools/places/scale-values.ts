import { getCachedNumberFormat } from "@zoonk/utils/localized-number";
import { type z } from "zod";
import { type Scale, type levelScaleSchema, type numberScaleSchema } from "./place-schema";
import { roundToStep } from "./round-to-step";

type NumberScale = z.infer<typeof numberScaleSchema>;
type LevelScale = z.infer<typeof levelScaleSchema>;
export type MarkedScale = LevelScale | NumberScale;

/** What a teacher enters: a number, a level's key, or nothing yet. */
export type MarkValue = number | string | null;

type ShownMark = { label: string | null; number: string | null };

function getEnds(scale: MarkedScale): { best: number; worst: number } {
  if (scale.kind === "levels") {
    const values = scale.levels.map(({ value }) => value);
    return { best: Math.max(...values), worst: Math.min(...values) };
  }

  return scale.better === "higher"
    ? { best: scale.max, worst: scale.min }
    : { best: scale.min, worst: scale.max };
}

function isAtLeast({
  scale,
  than,
  value,
}: {
  scale: MarkedScale;
  than: number;
  value: number;
}): boolean {
  return scale.kind === "number" && scale.better === "lower" ? value <= than : value >= than;
}

export function getBetter({
  scale,
  values,
}: {
  scale: MarkedScale;
  values: [number, number];
}): number {
  const [first, second] = values;
  return isAtLeast({ scale, than: second, value: first }) ? first : second;
}

export function getWorse({
  scale,
  values,
}: {
  scale: MarkedScale;
  values: [number, number];
}): number {
  const [first, second] = values;
  return getBetter({ scale, values }) === first ? second : first;
}

function findLevel({ scale, value }: { scale: LevelScale; value: number }) {
  return scale.levels.reduce((closest, level) =>
    Math.abs(level.value - value) <= Math.abs(closest.value - value) ? level : closest,
  );
}

/** Throws for a value this scale can't hold, such as 11 of 10 or another scale's level. */
export function toNumber({ scale, value }: { scale: MarkedScale; value: number | string }): number {
  const { best, worst } = getEnds(scale);

  const number =
    scale.kind === "levels" ? scale.levels.find(({ key }) => key === value)?.value : value;

  if (
    typeof number !== "number" ||
    !Number.isFinite(number) ||
    number < Math.min(best, worst) ||
    number > Math.max(best, worst)
  ) {
    throw new Error(`The scale ${scale.key} has no mark ${value}`);
  }

  return number;
}

/** A result as a mark a teacher could have given: the number, or the closest level's key. */
export function toMarkValue({
  scale,
  value,
}: {
  scale: MarkedScale;
  value: number;
}): number | string {
  return scale.kind === "levels" ? findLevel({ scale, value }).key : value;
}

export function fromShare({ scale, share }: { scale: MarkedScale; share: number }): number {
  const { best, worst } = getEnds(scale);
  return worst + (best - worst) * share;
}

/** How far up the scale a value sits, from the worst mark (0) to the best (1). */
export function toShare({ scale, value }: { scale: MarkedScale; value: number }): number {
  const { best, worst } = getEnds(scale);
  return (value - worst) / (best - worst);
}

export function roundResult({ scale, value }: { scale: MarkedScale; value: number }): number {
  return scale.kind === "levels"
    ? findLevel({ scale, value }).value
    : roundToStep({ rounding: scale.rounding, step: scale.resultStep ?? scale.step, value });
}

/** A test's points as a mark on this scale, for a column that fills itself. */
export function markFromPoints({
  outOf,
  points,
  scale,
}: {
  outOf: number;
  points: number;
  scale: MarkedScale;
}): number | string {
  const value = fromShare({ scale, share: points / outOf });

  return scale.kind === "levels"
    ? findLevel({ scale, value }).key
    : roundToStep({ rounding: scale.rounding, step: scale.step, value });
}

export function getPassMark(scale: MarkedScale): number | null {
  return scale.kind === "levels"
    ? (scale.levels.find(({ key }) => key === scale.pass)?.value ?? null)
    : (scale.pass ?? null);
}

/** How far up the scale the pass mark sits, from the worst mark (0) to the best (1). */
export function getPassShare(scale: MarkedScale): number | null {
  const pass = getPassMark(scale);
  return pass === null ? null : toShare({ scale, value: pass });
}

export function passes({ scale, value }: { scale: MarkedScale; value: number }): boolean {
  const pass = getPassMark(scale);
  return pass === null || isAtLeast({ scale, than: pass, value });
}

function countDecimals(step: number): number {
  return String(step).split(".")[1]?.length ?? 0;
}

/** "7,5" in Portuguese, "86" and "B" in the US, "As expected" where the scale is words. */
export function showMark({
  language,
  scale,
  value,
}: {
  language: string;
  scale: MarkedScale;
  value: number;
}): ShownMark {
  if (scale.kind === "levels") {
    const { label } = findLevel({ scale, value });
    return { label: label[language] ?? Object.values(label)[0] ?? null, number: null };
  }

  const digits = countDecimals(Math.min(scale.resultStep ?? scale.step, scale.step));
  const band = scale.bands?.find(({ from }) => isAtLeast({ scale, than: from, value }));

  return {
    label: band?.label ?? null,
    number: getCachedNumberFormat(language, {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    }).format(value),
  };
}

export function isMarked(scale: Scale | null): scale is MarkedScale {
  return scale !== null && scale.kind !== "comment";
}

/** What a mark is, apart from how it reads. Once marks are given, this can't change under them. */
export function isSameScale(a: Scale | null, b: Scale | null): boolean {
  if (!a || !b || a.kind !== b.kind) {
    return a === b;
  }

  if (a.kind === "number" && b.kind === "number") {
    return a.better === b.better && a.max === b.max && a.min === b.min && a.step === b.step;
  }

  return a.kind === "levels" && b.kind === "levels"
    ? a.levels.length === b.levels.length &&
        a.levels.every(({ key }, index) => key === b.levels[index]?.key)
    : a.kind === b.kind;
}
