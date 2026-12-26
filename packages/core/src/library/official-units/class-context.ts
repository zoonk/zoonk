import { type ClassLesson } from "@zoonk/ai/tasks/schools/format-school-class";
import { type WriteSchoolClassParams } from "@zoonk/ai/tasks/schools/write-school-class";
import { type PlanSource, type SchoolUnitInput, type TaughtPart } from "./school-unit-contract";

/** Everything one item's class is written from. */
export type ClassInput = {
  code: string;
  lessons: ClassLesson[];
  parts: TaughtPart[];
  /** Formatted excerpts of the unit's official documents. */
  sources?: string;
  sourceNames: PlanSource[];
  unit: SchoolUnitInput;
};

export function toClassContext({
  code,
  lessons,
  parts,
  sources,
  unit,
}: ClassInput): Omit<WriteSchoolClassParams, "fix" | "model" | "reasoning" | "useFallback"> {
  const item = unit.items.find((entry) => entry.code === code);

  if (!item) {
    throw new Error(`The unit has no item ${code}`);
  }

  return {
    analytics: { ...unit.analytics, contentScope: "shared" },
    country: unit.country,
    grade: unit.grade,
    inClass: parts.filter(({ inClass }) => inClass),
    item,
    language: unit.language,
    lessons,
    minutes: unit.minutes,
    parts,
    sources,
    stage: unit.stage,
    subject: unit.subject,
  };
}
