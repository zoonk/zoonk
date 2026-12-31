import { studiedDaySchema } from "@zoonk/core/progress/studied-day-contract";
import { BELT_COLORS_ORDER } from "@zoonk/utils/belt-level";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { z } from "zod";

const SCORE_DAYPART_COUNT = 4;

const logicalDateSchema = z.iso
  .date()
  .meta({
    description: "Learner-local calendar date without a time or UTC offset",
    examples: ["2026-07-27"],
  });

const scorePerformanceSchema = z.object({
  correctAnswers: z.int().min(0),
  incorrectAnswers: z.int().min(0),
  score: z.number().min(0).max(100),
  totalAnswers: z.int().min(0),
});

const learningActivityTotalsSchema = z.object({
  learningDays: z.int().min(0),
  totalLearningSeconds: z.int().min(0),
  totalLessonCompletions: z
    .number()
    .int()
    .min(0)
    .meta({
      description:
        "Everything finished, lessons, replays, reviews, practice, calls, mocks and tests included",
    }),
});

const energyLevelSchema = z.object({ currentEnergy: z.number().min(0).max(100) });

const beltSchema = z.enum(BELT_COLORS_ORDER);

const beltLevelSchema = z.object({
  belt: beltSchema,
  bpPerLevel: z.int().min(0),
  bpToNextLevel: z.int().min(0),
  isMaxLevel: z.boolean(),
  level: z.int().min(1).max(10),
  nextBelt: z
    .object({ belt: beltSchema, brainPowerToGo: z.int().min(1), startBrainPower: z.int().min(0) })
    .nullable()
    .meta({
      description:
        "The belt after the learner's current one, the total Brain Power where it starts and how much more that takes; null on Black, the last belt",
    }),
  progressInLevel: z.int().min(0),
  totalBrainPower: z.int().min(0),
});

export const WEEKDAY_KEYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

const weekdaySchema = z.enum(WEEKDAY_KEYS);

export const DAYPART_KEYS = ["night", "morning", "afternoon", "evening"] as const;

const daypartSchema = z.enum(DAYPART_KEYS);

const weekdayScorePatternSchema = scorePerformanceSchema.extend({ dayOfWeek: weekdaySchema });

const timeScorePatternSchema = scorePerformanceSchema.extend({ period: daypartSchema });

const strongestScorePatternsSchema = z.object({
  strongestTime: timeScorePatternSchema.nullable(),
  strongestWeekday: weekdayScorePatternSchema.nullable(),
});

export const currentUserProgressResponseSchema = z
  .object({
    activity: learningActivityTotalsSchema,
    energy: energyLevelSchema.nullable(),
    level: beltLevelSchema.nullable(),
    score: scorePerformanceSchema.nullable(),
    scorePatterns: strongestScorePatternsSchema.nullable(),
  })
  .meta({ id: "CurrentUserProgressResponse" });

export const currentUserActivityResponseSchema = z
  .object({
    activity: learningActivityTotalsSchema.extend({
      days: z.array(
        z
          .object({
            date: logicalDateSchema,
            lessonCompletions: z
              .number()
              .int()
              .min(0)
              .meta({
                description:
                  "Everything finished that day (lessons, replays, reviews, practice, calls, mocks and tests); above zero exactly on a learning day",
              }),
            studied: studiedDaySchema.shape.studied,
            timeSpentSeconds: z
              .number()
              .int()
              .min(0)
              .meta({
                description: "Seconds studied that day; zero on a day that isn't a learning day",
              }),
          })
          .meta({ id: "CurrentUserActivityResponseActivityDaysInner" }),
      ),
    }),
  })
  .meta({ id: "CurrentUserActivityResponse" });

export const currentUserEnergyResponseSchema = z
  .object({
    energy: z
      .object({
        changes: z
          .object({
            correctAnswer: z.number(),
            dayWithoutStudy: z.number(),
            incorrectAnswer: z.number(),
          })
          .meta({
            description:
              "Points of Energy, out of 100, that one of each adds, or takes when negative. A day without study counts once it ends",
          }),
        currentEnergy: z.number().min(0).max(100),
        days: z.array(
          z.object({ date: logicalDateSchema, energy: z.number().min(0).max(100).nullable() }),
        ),
        insights: z
          .object({ averageEnergy: z.number().min(0).max(100), fullEnergyDays: z.int().min(0) })
          .nullable(),
      })
      .nullable(),
  })
  .meta({ id: "CurrentUserEnergyResponse" });

export const currentUserLevelResponseSchema = z
  .object({ level: beltLevelSchema.nullable() })
  .meta({ id: "CurrentUserLevelResponse" });

export const currentUserScoreResponseSchema = z
  .object({
    score: scorePerformanceSchema
      .extend({
        dataPoints: z.array(scorePerformanceSchema.extend({ date: logicalDateSchema })),
        periodEnd: logicalDateSchema,
        periodStart: logicalDateSchema,
      })
      .nullable(),
  })
  .meta({ id: "CurrentUserScoreResponse" });

const patternResult = {
  best: z
    .boolean()
    .meta({
      description:
        "True for every qualifying group tied at the highest whole percent when the verdict is best",
    }),
  percent: z
    .number()
    .int()
    .min(0)
    .max(100)
    .meta({
      description:
        "Share correct rounded to the nearest whole percent, zero when there are no answers",
    }),
};

const scorePatternVerdictSchema = z
  .object({
    kind: z
      .enum(["best", "even", "notEnough"])
      .meta({
        description:
          "best: one or more groups stand out at the highest whole percent; even: the groups that count score a few points apart, so any of them works; notEnough: fewer than two groups count",
      }),
    points: z
      .number()
      .int()
      .min(0)
      .nullable()
      .meta({
        description: "For even, how many points apart they score, rounded up; null otherwise",
      }),
  })
  .meta({ id: "ScorePatternVerdict" });

export const currentUserScorePatternsResponseSchema = z
  .object({
    patterns: strongestScorePatternsSchema
      .extend({
        dayVerdict: scorePatternVerdictSchema,
        minimumAnswers: z
          .number()
          .int()
          .min(1)
          .meta({
            description:
              "Answers a day or a time of day needs to count, so one lucky answer never makes a pattern; one with fewer shows but doesn't count",
          }),
        timeVerdict: scorePatternVerdictSchema,
        times: z.array(timeScorePatternSchema.extend(patternResult)).length(SCORE_DAYPART_COUNT),
        weekSpread: z
          .object({ high: z.number().min(0).max(100), low: z.number().min(0).max(100) })
          .nullable()
          .meta({
            description:
              "The lowest and highest score of the days that count; null while fewer than two count",
          }),
        weekdays: z.array(weekdayScorePatternSchema.extend(patternResult)).length(DAYS_PER_WEEK),
      })
      .nullable(),
  })
  .meta({ id: "CurrentUserScorePatternsResponse" });
