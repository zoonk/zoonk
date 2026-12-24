import { type getGrading } from "@zoonk/core/schools/settings/get-settings";

type Answer = Awaited<ReturnType<typeof getGrading>>;
type Grading = Extract<Answer, { data: unknown }>["data"];

export type GradingGroup = Omit<Grading["groups"][number], "grades"> & {
  grades: string[];
  /** "Kindergarten – Grade 8". */
  name: string;
};

export type GradingScale = NonNullable<GradingGroup["scale"]>;
export type NumberScale = Extract<GradingScale, { kind: "number" }>;
export type LevelScale = Extract<GradingScale, { kind: "levels" }>;
export type MarksPassing = Extract<NonNullable<GradingGroup["passing"]>, { kind: "marks" }>;
