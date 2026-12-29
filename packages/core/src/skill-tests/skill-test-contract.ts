import { CourseLevel } from "@zoonk/db/enums";
import { CEFR_LEVELS, type CefrLevel } from "@zoonk/utils/cefr";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { languageConversationViewSchema } from "../language/conversations/conversation-contract";
import { LANGUAGE_SKILLS } from "../language/levels/skill-level-rules";
import { studyAnswerInputSchema } from "../sessions/contract";
import { SKILL_TEST_TEXT_LIMIT } from "./text-limit";

const MAX_QUERY = 200;
const language = z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/u);
const level = z.enum(CEFR_LEVELS);

/** An overview is a look around a subject, so there's nothing to prove in it. */
const courseLevel = z.enum(CourseLevel).exclude(["overview"]);

export const TESTED_LEVELS = courseLevel.options;

export const skillTestQuerySchema = z
  .strictObject({
    courseId: uuidSchema().optional(),
    language,
    query: z.string().trim().min(1).max(MAX_QUERY).optional(),
    skillId: uuidSchema()
      .optional()
      .meta({
        description:
          "One of the skills on the learner's own page: the level they finished, or every level of what they typed",
      }),
    targetLanguage: language.optional(),
  })
  .refine(
    ({ courseId, query, skillId, targetLanguage }) =>
      [courseId, query, skillId, targetLanguage].filter(Boolean).length === 1,
  );

export const skillTestTargetSchema = z
  .discriminatedUnion("kind", [
    z.strictObject({ courseId: uuidSchema(), courseLevel, kind: z.literal("course") }),
    z.strictObject({ kind: z.literal("languageLevel"), level, targetLanguage: language }),
  ])
  .meta({ id: "SkillTestTarget" });

export const skillTestStartSchema = z
  .strictObject({
    language,
    moreTime: z.boolean(),
    profileSkillId: uuidSchema().optional(),
    target: skillTestTargetSchema,
  })
  .meta({ id: "SkillTestStart" });

export const skillTestAnswerSchema = studyAnswerInputSchema
  .omit({ timeZone: true })
  .strict()
  .meta({ id: "SkillTestAnswer" });

export const skillTestTextSchema = z
  .strictObject({
    isDone: z
      .boolean()
      .meta({
        description:
          "False saves a draft. True hands it in and requires the assigned word count unless time has run out",
      }),
    text: z.string().max(SKILL_TEST_TEXT_LIMIT),
  })
  .meta({ id: "SkillTestText" });

/** How long each level's text is. */
export const WRITING_WORDS: Record<CefrLevel, number> = {
  A1: 30,
  A2: 50,
  B1: 80,
  B2: 120,
  C1: 160,
  C2: 200,
};

export const passRules = {
  callSeconds: 120,
  course: 20,
  courseQuestions: 24,
  extendedMinutes: 90,
  listening: 6,
  minutes: 45,
  questionsPerSkill: 8,
  reading: 6,
};
export const skillTestOptionsSchema = z
  .object({
    access: z
      .enum(["open", "plusRequired"])
      .meta({
        description:
          "`plusRequired`: starting a test comes with Plus. The levels stay listed, and one already started goes on",
      }),
    moreTime: z.boolean().meta({ description: "Whether the learner has asked for accommodations" }),
    options: z.array(
      z
        .object({
          failedId: uuidSchema()
            .nullable()
            .meta({
              description:
                "The sitting they didn't pass, set until `retryAt`. Its result has what's left to learn",
            }),
          isSuggested: z
            .boolean()
            .meta({
              description: "The one to open on: the level they last studied, else the first",
            }),
          openId: uuidSchema().nullable(),
          retryAt: z.iso.datetime().nullable(),
          target: skillTestTargetSchema,
          testedAt: z.iso.datetime().nullable(),
          title: z.string().nullable(),
          topics: z
            .array(z.string())
            .meta({ description: "The first chapters of a course's level. Empty for a language" }),
          writingWords: z
            .int()
            .nullable()
            .meta({ description: "How long a language test's text is. Null for a course" }),
        })
        .meta({ id: "SkillTestOption" }),
    ),
    passRules: z
      .object({
        callSeconds: z.int(),
        course: z.int(),
        courseQuestions: z.int(),
        extendedMinutes: z.int(),
        listening: z.int(),
        minutes: z.int(),
        questionsPerSkill: z.int(),
        reading: z.int(),
      })
      .meta({
        description:
          "Minimum right answers in each part. Writing and speaking must each meet the requested language level.",
        id: "SkillTestPassRules",
      }),
  })
  .meta({ id: "SkillTestOptions" });

const skillTestResultSchema = z
  .object({
    goalId: uuidSchema()
      .nullable()
      .meta({
        description: "After a fail, the learner's active plan for this course or language, if any",
      }),
    passed: z.boolean(),
    retryAt: z.iso.datetime().nullable(),
    score: z
      .object({
        questions: z.int().positive(),
        right: z.int().nonnegative(),
        toPass: z.int().positive().meta({ description: "How many right answers pass it" }),
      })
      .nullable()
      .meta({
        description: "After a fail in a course's test. Null for a language, which isn't a count",
        id: "SkillTestScore",
      }),
    skillId: uuidSchema()
      .nullable()
      .meta({
        description:
          "After a pass, the skill on the learner's page it earned, shown only once they switch it on",
      }),
    skills: z.array(z.enum(LANGUAGE_SKILLS)),
    testedAt: z.iso.datetime().nullable(),
    topics: z.array(
      z
        .object({
          chapterId: uuidSchema().nullable(),
          lessonCount: z.int().nonnegative(),
          lessonId: uuidSchema()
            .nullable()
            .meta({
              description: "The first of its lessons. Null while the course has none on it",
            }),
          name: z.string(),
          skillId: uuidSchema(),
        })
        .meta({ id: "SkillTestTopic" }),
    ),
  })
  .meta({
    description:
      "What's still to go after a fail is `topics` for a course and `skills` for a language",
    id: "SkillTestResult",
  });

export const skillTestShape = {
  answered: z.int().nonnegative(),
  conversation: languageConversationViewSchema
    .nullable()
    .meta({
      description:
        "Set at the speaking stage. Connect through the conversation's calls endpoint and submit its turns to the sitting. A call started before `dueAt` is heard out",
    }),
  dueAt: z.iso
    .datetime()
    .nullable()
    .meta({
      description:
        "Null while the clock is stopped: something of ours failed, such as every call. `secondsLeft` says what's left",
    }),
  id: uuidSchema(),
  now: z.iso.datetime().meta({ description: "The server clock at this read" }),
  profileSkillId: uuidSchema().nullable(),
  result: skillTestResultSchema.nullable(),
  secondsLeft: z
    .int()
    .positive()
    .nullable()
    .meta({ description: "Set while the clock is stopped" }),
  stage: z
    .enum(["question", "writing", "speaking", "paused", "finish", "finished"])
    .meta({
      description:
        "`paused` shows nothing of what's next until the learner goes on, today or any other day. A save that goes through or a call that starts also goes on",
    }),
  target: skillTestTargetSchema,
  title: z.string().nullable(),
  total: z
    .int()
    .positive()
    .meta({ description: "Number of questions, excluding writing and speaking" }),
  writing: z
    .object({
      prompt: z.string(),
      text: z.string().meta({ description: "What the learner saved so far, on any device" }),
      words: z.int().positive().meta({ description: "How many words to write" }),
    })
    .nullable()
    .meta({ description: "Set at the writing stage", id: "SkillTestWriting" }),
};

export type SkillTestStart = z.infer<typeof skillTestStartSchema>;
export type SkillTestText = z.infer<typeof skillTestTextSchema>;
export type SkillTestQuery = z.infer<typeof skillTestQuerySchema>;
export type SkillTestOptions = z.infer<typeof skillTestOptionsSchema>;
export type SkillTestTarget = z.infer<typeof skillTestTargetSchema>;
export type SkillTestResult = z.infer<typeof skillTestResultSchema>;
