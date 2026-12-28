import { CourseLevel } from "@zoonk/db/enums";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { LANGUAGE_SKILLS } from "../language/levels/skill-level-rules";

const MAX_QUERY = 200;
const MAX_TEXT = 4000;
const language = z.string().regex(/^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/u);
const level = z.enum(CEFR_LEVELS);
const courseLevel = z.enum(CourseLevel);

export const skillTestQuerySchema = z
  .strictObject({
    courseId: uuidSchema().optional(),
    language,
    query: z.string().trim().min(1).max(MAX_QUERY).optional(),
    targetLanguage: language.optional(),
  })
  .refine(
    (input) => [input.courseId, input.query, input.targetLanguage].filter(Boolean).length === 1,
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

export const skillTestTextSchema = z
  .strictObject({ text: z.string().trim().min(1).max(MAX_TEXT) })
  .meta({ id: "SkillTestText" });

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
    moreTime: z.boolean().meta({ description: "Whether the learner has asked for accommodations" }),
    options: z.array(
      z
        .object({
          openId: uuidSchema().nullable(),
          retryAt: z.iso.datetime().nullable(),
          target: skillTestTargetSchema,
          testedAt: z.iso.datetime().nullable(),
          title: z.string().nullable(),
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
    passed: z.boolean(),
    retryAt: z.iso.datetime().nullable(),
    skills: z.array(z.enum(LANGUAGE_SKILLS)),
    testedAt: z.iso.datetime().nullable(),
    topics: z.array(
      z
        .object({
          chapterId: uuidSchema().nullable(),
          lessonId: uuidSchema().nullable(),
          name: z.string(),
          skillId: uuidSchema(),
        })
        .meta({ id: "SkillTestTopic" }),
    ),
  })
  .meta({ id: "SkillTestResult" });

export const skillTestShape = {
  answered: z.int().nonnegative(),
  conversationId: uuidSchema()
    .nullable()
    .meta({
      description:
        "Set at the speaking stage. Connect through the conversation's calls endpoint and submit its turns to the sitting",
    }),
  dueAt: z.iso.datetime(),
  id: uuidSchema(),
  now: z.iso.datetime().meta({ description: "The server clock at this read" }),
  profileSkillId: uuidSchema().nullable(),
  result: skillTestResultSchema.nullable(),
  stage: z.enum(["question", "writing", "speaking", "finish", "finished"]),
  target: skillTestTargetSchema,
  title: z.string().nullable(),
  total: z
    .int()
    .positive()
    .meta({ description: "Number of questions, excluding writing and speaking" }),
  writingPrompt: z.string().nullable(),
};

export type SkillTestStart = z.infer<typeof skillTestStartSchema>;
export type SkillTestQuery = z.infer<typeof skillTestQuerySchema>;
export type SkillTestOptions = z.infer<typeof skillTestOptionsSchema>;
export type SkillTestTarget = z.infer<typeof skillTestTargetSchema>;
export type SkillTestResult = z.infer<typeof skillTestResultSchema>;
