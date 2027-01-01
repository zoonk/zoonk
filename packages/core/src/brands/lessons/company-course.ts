import { AcademyCourseKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  pictureAreaSchema,
  productVideoSchema,
} from "../../library/steps/contract/product-screen-schemas";

export const brandCourseProductSchema = z
  .object({ id: uuidSchema(), name: z.string(), slug: z.string() })
  .meta({ description: "What the course is about", id: "BrandCourseProduct" });

const coverPictureSchema = z
  .object({
    frame: pictureAreaSchema
      .nullable()
      .meta({ description: "The part of the picture its screen shows, or null for all of it" }),
    height: z.int().nullable(),
    url: z.string(),
    width: z.int().nullable(),
  })
  .meta({ id: "CoverPicture" });

export type CoverPicture = z.infer<typeof coverPictureSchema>;

const lessonCoverSchema = z
  .object({
    icon: z
      .string()
      .nullable()
      .meta({
        description:
          "A thin icon, as an SVG path on a 24 by 24 grid that has only M, L, C and Z with full coordinates. It's drawn as a line 1.5 wide with round ends, in the color of the words beside it",
      }),
    picture: coverPictureSchema.nullable().meta({ description: "Its first picture, a photo" }),
  })
  .meta({
    description:
      "What stands beside a lesson's title: a thin icon, or its own first picture when that's a photo. Both are null while nobody picked one",
    id: "LessonCover",
  });

export type LessonCover = z.infer<typeof lessonCoverSchema>;

const courseOpeningSchema = z
  .object({
    picture: coverPictureSchema,
    video: productVideoSchema
      .nullable()
      .meta({ description: "Plays over the picture, which is a moment of it" }),
  })
  .meta({
    description: "What its first lesson opens on, which shows what people make or who teaches it",
    id: "CourseOpening",
  });

export type CourseOpening = z.infer<typeof courseOpeningSchema>;

const courseLessonSchema = z
  .object({
    id: uuidSchema(),
    slug: z.string().meta({ description: "Its address within its course" }),
    title: z.string(),
  })
  .meta({ id: "CompanyCourseLesson" });

export type CourseLesson = z.infer<typeof courseLessonSchema>;

const courseChapterSchema = z
  .object({ id: uuidSchema(), lessons: z.array(courseLessonSchema).min(1), title: z.string() })
  .meta({ id: "CompanyCourseChapter" });

export const companyCourseSchema = z
  .object({
    chapters: z
      .array(courseChapterSchema)
      .min(1)
      .meta({
        description:
          "In order, each with its lessons in order. A single lesson is one by itself, and then `title` is its name too. A course of one chapter shows its lessons without the chapter's title",
      }),
    cover: lessonCoverSchema,
    id: uuidSchema(),
    kind: z
      .enum(AcademyCourseKind)
      .meta({
        description:
          "`why`: why the product is worth it, for someone deciding. `howTo`: how to do something with it, for someone who has it",
      }),
    language: z
      .string()
      .meta({
        description:
          "What it's written in: the language asked for, or another one of the page's when it isn't in that one",
      }),
    line: z
      .string()
      .nullable()
      .meta({
        description: "What someone has by the end of a course. Null for a lesson by itself",
      }),
    minutes: z
      .int()
      .positive()
      .meta({ description: "About how long all of it takes, doing each step" }),
    needs: z
      .string()
      .nullable()
      .meta({
        description:
          "What people need before they start a course, in a sentence. Null when it needs nothing, or for a lesson by itself",
      }),
    opening: courseOpeningSchema
      .nullable()
      .meta({ description: "Null when its first lesson opens on words or code" }),
    product: brandCourseProductSchema,
    slug: z.string().meta({ description: "Its address under the brand, which never changes" }),
    title: z.string(),
    topicId: uuidSchema()
      .nullable()
      .meta({ description: "The one of the brand's `topics` it's in, or null for none" }),
  })
  .meta({
    description: "A lesson the company made about its product, or a course of them",
    id: "CompanyCourse",
  });

export type CompanyCourse = z.infer<typeof companyCourseSchema>;

/** Its lessons in the order someone plays them. */
export function listCourseLessons({ chapters }: Pick<CompanyCourse, "chapters">): CourseLesson[] {
  return chapters.flatMap(({ lessons }) => lessons);
}

type Taught = { chapters: readonly { lessons: readonly unknown[] }[] };

/** A course has a page of its own; a lesson by itself plays at once. */
export function isCourse({ chapters }: Taught): boolean {
  return chapters.flatMap(({ lessons }) => lessons).length > 1;
}

/** A lesson by itself is named as its card is. */
export function getPageLessonTitle({
  course,
  lesson,
}: {
  course: Taught & { title: string };
  lesson: { title: string };
}): string {
  return isCourse(course) ? lesson.title : course.title;
}
