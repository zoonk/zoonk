import { CourseLevel } from "@zoonk/db/enums";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { LANGUAGE_AIMS } from "../language/aims/language-aims";

const nextLevelCourseSchema = z
  .object({
    brandSlug: z.string().meta({ description: "With `courseSlug`, the course's public page" }),
    courseId: uuidSchema(),
    courseSlug: z.string(),
    title: z.string(),
  })
  .meta({ id: "NextLevelCourse" });

export const nextLevelOfferSchema = z
  .discriminatedUnion("kind", [
    z
      .object({
        field: nextLevelCourseSchema
          .optional()
          .meta({
            description:
              "The published course covering the wider subject of a bounded learning goal",
          }),
        goalId: uuidSchema(),
        kind: z.literal("level"),
        level: z.enum(CourseLevel),
        startedGoalId: uuidSchema()
          .nullable()
          .meta({ description: "The goal that already continues this one; null before it starts" }),
        title: z.string().meta({ description: "What the next level studies" }),
      })
      .meta({
        description: "A new goal at the next level of the plan's course: `continueGoalAtNextLevel`",
        id: "NextLevelOfferLevel",
      }),
    z
      .object({
        from: z.enum(CEFR_LEVELS),
        goalId: uuidSchema(),
        kind: z.literal("aim"),
        to: z.enum(CEFR_LEVELS),
      })
      .meta({
        description: "The same language goal with a higher aim: the plan change `setAim` to `to`",
        id: "NextLevelOfferAim",
      }),
    z
      .object({
        courses: z.array(nextLevelCourseSchema),
        goalId: uuidSchema(),
        kind: z.literal("related"),
      })
      .meta({
        description: "Public courses the plan drew from, where the goal has no next level",
        id: "NextLevelOfferRelated",
      }),
  ])
  .meta({ description: "Where a finished goal can go on", id: "NextLevelOffer" });

const [courseLevel, higherAim, relatedCourses] = nextLevelOfferSchema.options;

export const pathNextLevelOfferSchema = z
  .discriminatedUnion("kind", [
    courseLevel,
    higherAim.extend({ to: z.enum(LANGUAGE_AIMS) }).meta({ id: "PathNextLevelAim" }),
    relatedCourses,
  ])
  .meta({ id: "PathNextLevelOffer" });

export type PathNextLevelOffer = z.infer<typeof pathNextLevelOfferSchema>;

export type NextLevelOffer = z.infer<typeof nextLevelOfferSchema>;
