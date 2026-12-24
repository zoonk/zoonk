import { z } from "zod";
import {
  type AttendanceMinimum,
  type Scale,
  levelScaleSchema,
  numberScaleSchema,
  scaleSchema,
} from "../places/place-schema";
import { ruleFor } from "../places/rule-for";
import { type YearRules } from "../places/year-schema";
import { setRuleForGrades } from "./rule-by-grade";

const share = z.number().min(0).max(1);

const numberScale = z.strictObject({
  bands: numberScaleSchema.shape.bands,
  better: numberScaleSchema.shape.better,
  kind: z.literal("number"),
  max: z.number(),
  min: z.number(),
  pass: z.number().optional(),
  step: z.number().positive(),
});

const levelScale = z.strictObject({
  kind: z.literal("levels"),
  levels: levelScaleSchema.shape.levels,
  pass: levelScaleSchema.shape.pass,
});

/** What a person can change about how a grade is marked and passed. What's missing stays. */
export const gradingChangeSchema = z.strictObject({
  /** The least attendance, which `decides` who passes or is only watched. Null when nobody counts it. */
  attendance: z.strictObject({ decides: z.boolean(), share }).nullable().optional(),
  /** A level for each official skill in their reports, instead of one for each subject. It takes levels. */
  bySkill: z.boolean().optional(),
  /** What each habit of work is marked on, beside any scale. Null when they aren't marked. */
  habits: z.strictObject({ levels: levelScaleSchema.shape.levels }).nullable().optional(),
  passing: z
    .discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("always") }),
      z.strictObject({
        by: z.enum(["area", "subject", "year"]),
        carry: z.int().min(0),
        council: z.boolean(),
        kind: z.literal("marks"),
        recovery: z.enum(["average", "better", "latest"]).nullable(),
      }),
    ])
    .optional(),
  scale: z
    .discriminatedUnion("kind", [
      numberScale,
      levelScale,
      z.strictObject({ kind: z.literal("comment") }),
    ])
    .optional(),
});
export type GradingChange = z.infer<typeof gradingChangeSchema>;

export type GradingRules = Pick<YearRules, "attendance" | "passing" | "reportCard" | "scales">;
type HabitRule = YearRules["reportCard"]["habits"][number];
type GradedRules = GradingRules & Pick<YearRules, "stages">;

/** A key nobody uses yet: marks never name their scale, so it only tells two of them apart. */
function nameScales(scales: Scale[]): Scale[] {
  const keys = scales.map(({ key }) => key);

  return scales.map((scale, index) =>
    keys.indexOf(scale.key) === index ? scale : { ...scale, key: `${scale.key}-${index + 1}` },
  );
}

function changeScales({
  grades,
  next,
  rules: { scales, stages },
}: {
  grades: readonly string[];
  next: NonNullable<GradingChange["scale"]>;
  rules: GradedRules;
}): Scale[] {
  const before = ruleFor({ grade: grades[0] ?? "", rules: scales, stages });
  const kept = before?.kind === "number" && next.kind === "number" ? before : null;

  const scale = scaleSchema.parse({
    ...next,
    ...(kept && { resultStep: kept.resultStep, rounding: kept.rounding }),
    key: before?.key ?? next.kind,
  });

  return nameScales(setRuleForGrades({ grades, rule: scale, rules: scales, stages }));
}

/** The rule as it was, its law too, unless what was sent says something else. */
function changeMinimum({
  minimum,
  next,
}: {
  minimum: AttendanceMinimum | null;
  next: NonNullable<GradingChange["attendance"]> | null;
}): AttendanceMinimum | null {
  if (!next || (minimum?.share === next.share && minimum.decides === next.decides)) {
    return next && minimum;
  }

  const planFrom = minimum?.planFrom;

  return {
    ...next,
    over: minimum?.over ?? "year",
    planFrom: planFrom !== undefined && planFrom < next.share ? planFrom : undefined,
  };
}

/** The year's rules with the change on them, for the given grades alone. */
export function applyGradingChange({
  change: { attendance, bySkill, habits, passing, scale },
  grades,
  rules,
}: {
  change: GradingChange;
  grades: readonly string[];
  rules: GradedRules;
}): Partial<GradingRules> {
  const { stages } = rules;
  const [grade = ""] = grades;
  const minimum = ruleFor({ grade, rules: rules.attendance.minimums, stages });
  const passingNow = ruleFor({ grade, rules: rules.passing, stages });
  // A number can't be a skill's level, so it takes the subjects back with it.
  const isBySkill = scale && scale.kind !== "levels" ? false : bySkill;
  const recovery = passingNow?.kind === "marks" ? passingNow.recovery : undefined;

  return {
    ...(attendance !== undefined && {
      attendance: {
        ...rules.attendance,
        minimums: setRuleForGrades({
          grades,
          rule: changeMinimum({ minimum, next: attendance }),
          rules: rules.attendance.minimums,
          stages,
        }),
      },
    }),
    ...(passing && {
      passing: setRuleForGrades({
        grades,
        rule:
          passing.kind === "always"
            ? { kind: "always" }
            : {
                ...passing,
                recovery: passing.recovery
                  ? { keep: passing.recovery, most: recovery?.most }
                  : undefined,
              },
        rules: rules.passing,
        stages,
      }),
    }),
    ...((isBySkill !== undefined || habits !== undefined) && {
      reportCard: {
        ...rules.reportCard,
        ...(isBySkill !== undefined && {
          bySkill: setRuleForGrades({
            grades,
            rule: isBySkill ? {} : null,
            rules: rules.reportCard.bySkill,
            stages,
          }),
        }),
        ...(habits !== undefined && {
          habits: setRuleForGrades<HabitRule>({
            grades,
            rule: habits,
            rules: rules.reportCard.habits,
            stages,
          }),
        }),
      },
    }),
    ...(scale && { scales: changeScales({ grades, next: scale, rules }) }),
  };
}
