import { z } from "zod";
import { type Scale } from "../places/place-schema";
import { roundToStep } from "../places/round-to-step";
import { isMarked } from "../places/scale-values";

const excused = z.strictObject({ is: z.literal("excused") });

const given = z.strictObject({ is: z.literal("mark"), value: z.union([z.number(), z.string()]) });

/** A mark, or that it doesn't count for them. */
export const givenMarkSchema = z
  .discriminatedUnion("is", [excused, given])
  .meta({ id: "GivenMark" });

/** The same, or nothing. */
export const typedMarkSchema = z
  .discriminatedUnion("is", [z.strictObject({ is: z.literal("blank") }), excused, given])
  .meta({ id: "TypedMark" });

export type TypedMark = z.infer<typeof typedMarkSchema>;

type SavedMark = { isExcused: boolean; level: string | null; number: number | null };

export function toTypedMark(mark: SavedMark | null | undefined): TypedMark {
  if (mark?.isExcused) {
    return { is: "excused" };
  }

  const value = mark?.level ?? mark?.number ?? null;
  return value === null ? { is: "blank" } : { is: "mark", value };
}

export function isSameMark(a: TypedMark, b: TypedMark): boolean {
  return a.is === b.is && (a.is !== "mark" || b.is !== "mark" || a.value === b.value);
}

/** Fits a number to the scale's own steps, as 7.55 is 7.6 where marks go by tenths. Null when it can't hold it. */
export function fitMark({
  scale,
  value,
}: {
  scale: Scale | null;
  value: number | string;
}): number | string | null {
  if (!isMarked(scale)) {
    return null;
  }

  if (scale.kind === "levels") {
    return scale.levels.some(({ key }) => key === value) ? value : null;
  }

  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < scale.min ||
    value > scale.max
  ) {
    return null;
  }

  return roundToStep({ rounding: scale.rounding, step: scale.step, value });
}

const BLANK = /^(?:|[-–—]|abs|absent|aus|ausente|falta|n\/a)$/iu;
const NUMBER = /^[+-]?\d+(?:[.,]\d+)?\s*%?$/u;

/**
 * What somebody typed or pasted, as this scale has it: "7,5" and "7.5" are one mark, a level goes by its name
 * and "abs" is a blank, never a zero. Null for what isn't a mark here.
 */
export function readTypedMark({
  scale,
  text,
}: {
  scale: Scale | null;
  text: string;
}): TypedMark | null {
  const said = text.trim();

  if (BLANK.test(said) && !findLevel(scale, said)) {
    return { is: "blank" };
  }

  const read = NUMBER.test(said) ? Number(said.replace("%", "").trim().replace(",", ".")) : said;
  const value = fitMark({ scale, value: findLevel(scale, said) ?? read });
  return value === null ? null : { is: "mark", value };
}

function findLevel(scale: Scale | null, said: string): string | null {
  const word = said.toLocaleLowerCase();

  return scale?.kind === "levels"
    ? (scale.levels.find(({ key, label }) =>
        [key, ...Object.values(label)].some((name) => name.toLocaleLowerCase() === word),
      )?.key ?? null)
    : null;
}
