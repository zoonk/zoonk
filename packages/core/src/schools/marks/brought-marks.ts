import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { type MarkValue } from "../places/scale-values";

const bySubject = z.record(z.string(), z.union([z.number(), z.string()]));

/** Results a student brought from the school before, under `marks` in their enrollment's `brought`. */
const broughtMarksSchema = z.object({
  /** By term, then by subject. */
  marks: z.record(z.string(), bySubject).optional(),
});

type Place = { subjectKey: string; termKey: string };

export function readBroughtMark(brought: unknown, { subjectKey, termKey }: Place): MarkValue {
  const { marks } = isJsonObject(brought) ? broughtMarksSchema.parse(brought) : {};
  return marks?.[termKey]?.[subjectKey] ?? null;
}

/** Everything else they brought stays as it was. Null takes a mark out, so its term is another school's again. */
export function writeBroughtMark(
  brought: unknown,
  { subjectKey, termKey, value }: Place & { value: MarkValue },
): Record<string, unknown> {
  const saved = isJsonObject(brought) ? brought : {};
  const { marks = {} } = broughtMarksSchema.parse(saved);
  const { [subjectKey]: _old, ...others } = marks[termKey] ?? {};
  const term = value === null ? others : { ...others, [subjectKey]: value };

  return { ...saved, marks: { ...marks, [termKey]: term } };
}
