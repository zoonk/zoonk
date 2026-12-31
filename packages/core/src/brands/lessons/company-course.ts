import { AcademyCourseKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { pictureAreaSchema } from "../../library/steps/contract/product-screen-schemas";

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

export const companyCourseSchema = z
  .object({
    cover: lessonCoverSchema,
    id: uuidSchema(),
    kind: z
      .enum(AcademyCourseKind)
      .meta({
        description:
          "`why`: why the product is worth it, for someone deciding. `howTo`: how to do one thing with it, for someone who has it",
      }),
    language: z
      .string()
      .meta({
        description:
          "What it's written in: the language asked for, or another one of the page's when it isn't in that one",
      }),
    lessons: z
      .array(z.object({ id: uuidSchema(), title: z.string() }))
      .meta({
        description:
          "In order. One as a rule, and then `title` is its name too: only what's learned in order has more",
      }),
    minutes: z.int().min(1).meta({ description: "How long all of its lessons take" }),
    product: brandCourseProductSchema,
    slug: z.string().meta({ description: "Its address under the brand, which never changes" }),
    title: z.string(),
    topicId: uuidSchema()
      .nullable()
      .meta({ description: "The one of the brand's `topics` it's in, or null for none" }),
    words: z.string().meta({ description: "Everything its screens say, to find it by" }),
  })
  .meta({
    description: "A lesson the company made about its product, or a few that go in order",
    id: "CompanyCourse",
  });

export type CompanyCourse = z.infer<typeof companyCourseSchema>;

/** A lesson of one course is named as its card is. */
export function getPageLessonTitle({
  course,
  lesson,
}: {
  course: { lessons: readonly unknown[]; title: string };
  lesson: { title: string };
}): string {
  return course.lessons.length > 1 ? lesson.title : course.title;
}
