import { CourseLevel } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const courseReleaseSchema = z
  .object({
    isPinned: z
      .boolean()
      .meta({ description: "The course stays on this release when new versions come out" }),
    name: z.string().meta({ description: "The release the course teaches" }),
  })
  .meta({ id: "CourseRelease" });

export const planProductCourseSchema = z
  .object({
    chapters: z
      .array(
        z.object({ chapterId: uuidSchema(), title: z.string() }).meta({ id: "ReleaseChapter" }),
      )
      .meta({ description: "Release chapters outside this plan, newest first" }),
    courseId: uuidSchema(),
    release: courseReleaseSchema,
  })
  .meta({ id: "PlanProductCourse" });

const planCourseLevelSchema = z
  .object({
    chapterCount: z
      .int()
      .min(0)
      .meta({ description: "Chapters the course has at this level so far" }),
    inPlan: z.boolean().meta({ description: "The plan teaches chapters from this level" }),
    level: z.enum(CourseLevel),
  })
  .meta({ id: "PlanCourseLevel" });

export const planCourseSchema = z
  .object({
    brandSlug: z
      .string()
      .nullable()
      .meta({
        description: "With `courseSlug`, the course's public page; null for private courses",
      }),
    chapterCount: z.int().min(0).meta({ description: "Chapters in the course, at every level" }),
    courseId: uuidSchema(),
    courseSlug: z.string(),
    levels: z
      .array(planCourseLevelSchema)
      .meta({
        description: "Overview to Advanced; empty for private courses, which have no levels",
      }),
    nextLevel: z
      .enum(CourseLevel)
      .nullable()
      .meta({ description: "The level after the plan's highest one; null at the top" }),
    planChapterCount: z.int().min(0).meta({ description: "The course's chapters the plan uses" }),
    title: z.string(),
  })
  .meta({ id: "PlanCourse" });

export type PlanCourseView = z.infer<typeof planCourseSchema>;
export type PlanCourseLevel = z.infer<typeof planCourseLevelSchema>;
