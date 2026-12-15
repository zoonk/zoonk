import { MAX_CEFR_SCORE } from "@zoonk/utils/cefr";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { USAGE_PERIODS } from "../../entitlements/contract";
import { speakingMockExamSchema } from "../../language/conversations/conversation-contract";
import { speakingPaperViewSchema } from "../../language/exam-speaking/speaking-contract";
import { LANGUAGE_SKILLS } from "../../language/levels/skill-level-rules";
import { grammarTipSchema } from "../../library/steps/contract/grammar-tip-schema";
import { chapterLessonChangeSchema } from "../../plans/chapter-lessons-contract";

const logicalDateSchema = z.iso.date();

const languageSkillLevelSchema = z
  .object({
    label: z.string().meta({ description: 'The CEFR level, "A2" or "A2+"' }),
    score: z
      .number()
      .min(0)
      .max(MAX_CEFR_SCORE)
      .meta({ description: "Half steps from A1 (0) to C2 (5)" }),
    skill: z.enum(LANGUAGE_SKILLS),
    startLabel: z.string().meta({ description: "The level at the level test" }),
    trend: z.enum(["up", "same", "down"]).meta({ description: "Since the level test" }),
  })
  .meta({ id: "LanguageSkillLevel" });

const levelTargetSchema = z
  .object({ label: z.string(), score: z.number().min(0).max(MAX_CEFR_SCORE) })
  .nullable()
  .meta({ description: "The level the learner aims for, when they gave one" });

const planLevelSchema = z
  .object({
    label: z.string().meta({ description: 'The plan\'s level, "A2+"' }),
    target: z
      .string()
      .nullable()
      .meta({
        description:
          "The level the learner aims for while the plan's level is below it; null once it reaches it or when they gave none",
      }),
  })
  .meta({ id: "LanguagePlanLevel" })
  .nullable()
  .meta({
    description:
      "The plan's level: the lowest CEFR level with lessons still to do, or the highest it holds once none are left, with \"+\" once half of that level's lessons are finished; null while the plan has no lessons",
  });

export const languageProgressViewSchema = z
  .object({
    canDo: z
      .array(z.object({ done: z.boolean(), text: z.string(), unitTitle: z.string() }))
      .meta({ description: '"I can" checks: finished units checked, the current unit\'s ahead' }),
    goal: z.object({
      displayName: z.string(),
      id: uuidSchema(),
      targetDate: logicalDateSchema.nullable(),
      targetLanguage: z.string(),
      title: z.string(),
    }),
    level: planLevelSchema,
    levels: z.array(languageSkillLevelSchema),
    speaking: speakingPaperViewSchema
      .nullable()
      .meta({
        description:
          "The speaking paper of the exam the goal prepares for (DELE, DELF or DALF, Goethe-Zertifikat, Cambridge English): each task starts with POST /v1/language-conversations, kind examSpeaking; null for other goals",
      }),
    speakingMock: speakingMockExamSchema
      .nullable()
      .meta({
        description:
          "The exam whose speaking mock the goal offers (IELTS or TOEFL iBT, POST /v1/language-conversations with kind speakingMock); null when none",
      }),
    speakingMockPaused: z
      .boolean()
      .meta({ description: "The speaking mock cannot start while live calls are paused" }),
    target: levelTargetSchema,
  })
  .meta({ id: "LanguageProgress" });

export type LanguageProgressView = z.infer<typeof languageProgressViewSchema>;

const LANGUAGE_MISTAKE_SKILLS = ["words", "listening", "speaking", "writing"] as const;

export type LanguageMistakeSkill = (typeof LANGUAGE_MISTAKE_SKILLS)[number];

const unitMistakeSchema = z.object({
  answer: z.string().nullable(),
  correctAnswer: z.string().nullable(),
  explanation: z.string().nullable(),
  id: uuidSchema(),
  question: z.string(),
  skill: z.enum(LANGUAGE_MISTAKE_SKILLS),
});

export const noticedPatternSchema = z.object({
  id: uuidSchema(),
  kind: z.enum(["pattern", "typos"]),
  title: z.string(),
});

export type NoticedPattern = z.infer<typeof noticedPatternSchema>;

const duePronunciationSchema = z.object({
  count: z.int().min(1),
  words: z.array(z.string()).meta({ description: "The first few" }),
});

export const practiceCallSchema = z
  .object({
    character: z
      .object({ name: z.string(), role: z.string() })
      .nullable()
      .meta({ description: "Who the learner talks to, once the unit's call was written" }),
    defaultMinutes: z.int(),
    limit: z
      .object({
        availableAt: z.iso
          .datetime()
          .nullable()
          .optional()
          .meta({
            description:
              "For `rolling30Days`: when call time comes back; null when none does. Absent for other periods",
          }),
        period: z.enum(USAGE_PERIODS),
        tier: z.enum(["free", "guest", "plus"]),
      })
      .nullable()
      .meta({
        description:
          "When no call time is left: which call time is used up (today's, the last 30 days', or a guest's plan without calls), which is when calls come back",
      }),
    minutes: z
      .array(z.int())
      .meta({
        description:
          "Every length the learner's plan allows, while any of their call time is left. A call runs its whole length; the time it uses can pass what's left, and then the next call waits",
      }),
    paused: z
      .boolean()
      .meta({
        description: "Calls are currently paused for this learner, whatever the call length",
      }),
    plusMinutes: z.array(z.int()).meta({ description: "Longer lengths that come with Plus" }),
  })
  .meta({ id: "LanguagePracticeCall" });

export const languageUnitViewSchema = z
  .object({
    canTestOut: z
      .boolean()
      .meta({
        description:
          "True while the unit's chapter test is available: lessons remain, and it wasn't failed today without a lesson studied in this unit since. A failed one is available again on the next learner-local day",
      }),
    conversation: practiceCallSchema,
    goalId: uuidSchema().nullable(),
    grammarTips: z.array(
      z.object({
        text: z.string(),
        tip: grammarTipSchema
          .optional()
          .meta({
            description:
              "The tip as structured steps, present on tips written as steps; `text` holds the same steps as plain text.",
          }),
        title: z.string(),
      }),
    ),
    lessonChange: chapterLessonChangeSchema.optional(),
    lessons: z
      .array(
        z.object({
          done: z.boolean(),
          lessonId: uuidSchema(),
          minutes: z.int().min(0),
          plan: z
            .enum(["planned", "notPlanned"])
            .meta({ description: "Whether the lesson counts in the Plan's unit row." }),
          state: z
            .enum(["done", "next", "upcoming"])
            .meta({
              description:
                "`next`: the one to open next, always a `planned` one: the lesson Today opens next when it's in this unit, else the plan's next",
            }),
          title: z.string(),
          written: z
            .boolean()
            .meta({
              description:
                "Its screens are written, so opening it starts no writing and apps may load it ahead",
            }),
        }),
      )
      .meta({ description: "In teaching order" }),
    mistakes: z.array(unitMistakeSchema).meta({ description: "Open mistakes, newest first" }),
    pattern: noticedPatternSchema
      .nullable()
      .meta({
        description:
          "A pattern noticed in this unit's mistakes in the last week, not practiced or dismissed yet",
      }),
    pronunciation: duePronunciationSchema
      .nullable()
      .meta({ description: "Mispronounced words in the language due to be said again today" }),
    summaries: z
      .array(z.object({ ideas: z.array(z.string()), lessonId: uuidSchema(), title: z.string() }))
      .meta({ description: "Summary cards of the unit's finished lessons, in lesson order" }),
    unit: z.object({
      chapterId: uuidSchema(),
      description: z.string(),
      levelRange: z
        .string()
        .meta({
          description:
            'The CEFR level of its lessons in the plan ("B1"), the span when they differ ("A2–B1"), or its band until each has a level ("A1–A2")',
        }),
      nextChapterId: uuidSchema()
        .nullable()
        .meta({
          description:
            "The unit the plan teaches after this one, the way on once this one is done; null for the plan's last unit or a unit outside the plan",
        }),
      objectives: z.array(z.string()),
      position: z.int().min(1).nullable(),
      title: z.string(),
    }),
    words: z.object({ count: z.int().min(0), sample: z.array(z.string()) }),
  })
  .meta({ id: "LanguageUnit" });

export type LanguageUnitView = z.infer<typeof languageUnitViewSchema>;

export const languageTodayViewSchema = z
  .object({
    level: planLevelSchema,
    pronunciation: duePronunciationSchema
      .nullable()
      .meta({ description: "Mispronounced words due to be said again today" }),
    speaking: z
      .object({
        access: z.enum(["open", "plusRequired", "callsPaused"]),
        title: z.string().meta({ description: 'The paper\'s exam and level, "B1 Preliminary"' }),
      })
      .nullable()
      .meta({
        description:
          "The speaking paper of the exam the goal names in its language (DELE, DELF or DALF, Goethe-Zertifikat, Cambridge English), to practice any time at its target level; null when it names none of them",
      }),
    targetLanguage: z
      .string()
      .meta({ description: "The language the goal learns, whose level the goal measures" }),
  })
  .meta({ id: "LanguageToday" });

export type LanguageTodayView = z.infer<typeof languageTodayViewSchema>;

export const languageUnitsViewSchema = z
  .object({
    alphabet: z
      .object({
        canDo: z.string().nullable(),
        lessonId: uuidSchema().meta({ description: "Open it anytime to practice the letters" }),
        pending: z
          .boolean()
          .meta({
            description:
              "The learner's sessions still open with it: not finished, not skipped, and the level test didn't show they read the script",
          }),
        title: z.string(),
      })
      .nullable()
      .meta({
        description:
          "The alphabet lesson of a language whose script isn't Latin, once written; null otherwise",
      }),
    goalId: uuidSchema(),
    units: z.array(
      z.object({
        chapterId: uuidSchema(),
        done: z.boolean().meta({ description: "Every lesson done, or a call for the unit won" }),
        lessonsDone: z.int().min(0),
        lessonsTotal: z.int().min(0),
        position: z.int().min(1),
        title: z.string(),
      }),
    ),
  })
  .meta({ id: "LanguageUnits" });

export type LanguageUnitsView = z.infer<typeof languageUnitsViewSchema>;
