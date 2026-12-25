import { ContentAudience, CourseLevel, MasteryState } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { goalReferenceSchema } from "../../goals/goal-reference-schema";
import { skillStateCountsSchema } from "../../learner/contract";
import { planCourseSchema } from "../../plans/plan-course-contract";

const countSchema = z.int().min(0);

const progressStateSchema = z.enum(["done", "current", "upcoming"]);

export const mapSkillSchema = z
  .object({
    description: z.string().nullable().meta({ description: "The idea in one sentence" }),
    fading: z.boolean().meta({ description: "Its chance of recall dropped: a review relights it" }),
    name: z.string(),
    prerequisiteIds: z
      .array(uuidSchema())
      .meta({ description: "Skills of the goal learned before this one: the map's links" }),
    retrievability: z
      .number()
      .min(0)
      .max(1)
      .nullable()
      .meta({ description: "The chance of recalling it now; null when never studied" }),
    skillId: uuidSchema(),
    state: z.enum(MasteryState),
  })
  .meta({ id: "MapSkill" });

const mapAreaSchema = z
  .object({
    areaId: z
      .string()
      .meta({
        description:
          "The chapter's id, or `skill:` and the topic's id before its lessons have a chapter",
      }),
    chapterId: uuidSchema()
      .nullable()
      .meta({ description: "Null before the skills have a chapter" }),
    counts: skillStateCountsSchema,
    courseId: uuidSchema().nullable().meta({ description: "The course the chapter belongs to" }),
    current: z.boolean().meta({ description: "The learner is here: the plan's next lesson" }),
    skills: z.array(mapSkillSchema),
    state: progressStateSchema,
    title: z.string(),
  })
  .meta({ id: "MapArea" });

const courseLinkSchema = z.object({
  brandSlug: z.string().meta({ description: "With `courseSlug`, the course's public page" }),
  courseId: uuidSchema(),
  courseSlug: z.string(),
  title: z.string(),
});

const studyNextSchema = z
  .object({
    nextLevel: z
      .object({
        chapterCount: countSchema.meta({ description: "Chapters outlined at that level so far" }),
        courseId: uuidSchema(),
        level: z.enum(CourseLevel),
        title: z.string(),
      })
      .nullable()
      .meta({
        description:
          "The next level of the plan's course, which `POST /v1/goals/{goalId}/next-level` starts; null at the top",
      }),
    related: z
      .array(courseLinkSchema)
      .meta({ description: "Other public courses the plan drew from, to explore next" }),
  })
  .meta({ id: "StudyNext" });

export const fieldMapViewSchema = z
  .object({
    areas: z
      .array(mapAreaSchema)
      .meta({ description: "Every chapter of the plan with its skills, in plan order" }),
    certificates: z
      .object({
        earned: z
          .array(
            z.object({
              code: z.string(),
              courseLevel: z.enum(CourseLevel).nullable(),
              locked: z
                .boolean()
                .meta({
                  description: "Earned without Plus, so it's locked until the learner subscribes",
                }),
            }),
          )
          .meta({
            description:
              "The certificates of this plan's levels and of the plan itself the learner holds, in level order with the plan's last; a level they certified in another goal too",
          }),
        unclaimed: z
          .array(
            z.object({
              audience: z
                .enum(ContentAudience)
                .nullable()
                .meta({
                  description: "Whom the course is written for; null for a general audience",
                }),
              courseLevel: z.enum(CourseLevel).nullable(),
            }),
          )
          .meta({
            description:
              "Finished levels, or the finished plan (`courseLevel` null), without a certificate yet; POST /v1/goals/{goalId}/certificates issues one",
          }),
      })
      .nullable()
      .meta({
        description:
          "A learn or exam goal's certificates: one per level of a Library course it finishes whole, and one for the plan when it finishes with lessons no certified level covers. Null until one is finished or held, and for language and explain goals",
        id: "PlanCertificates",
      }),
    counts: skillStateCountsSchema,
    course: planCourseSchema.nullable(),
    courses: z
      .array(z.object({ courseId: uuidSchema(), title: z.string() }))
      .meta({ description: "The courses the chapters come from, for the map's course view" }),
    goal: goalReferenceSchema,
    next: studyNextSchema
      .nullable()
      .meta({
        description:
          "What to study next, once nothing on the plan is left to do (its `state` is `finished`). Null before",
      }),
    refresh: z
      .object({
        emphasized: z
          .boolean()
          .meta({ description: "The goal is to refresh what the learner knew" }),
        skills: z
          .array(
            z.object({
              name: z.string(),
              retrievability: z.number().min(0).max(1).nullable(),
              skillId: uuidSchema(),
            }),
          )
          .meta({ description: "Skills fading now, most faded first" }),
      })
      .meta({ description: "Refresh mode and the skills fading now" }),
  })
  .meta({ id: "FieldMap" });

export type MapSkill = z.infer<typeof mapSkillSchema>;
export type FieldMapView = z.infer<typeof fieldMapViewSchema>;
export type MapArea = FieldMapView["areas"][number];
export type StudyNextView = z.infer<typeof studyNextSchema>;
