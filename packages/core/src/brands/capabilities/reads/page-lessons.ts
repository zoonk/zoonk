import "server-only";
import { db, foundRow } from "@zoonk/db";
import { AcademyCourseKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isCourse, listCourseLessons } from "../../lessons/company-course";
import { OWN_PICTURE } from "../../lessons/cover-icons";
import { type PlacedCourse, readPageOrder } from "../../lessons/page-order";
import { siteUrl } from "../../sites/site-url";
import { defineCapability } from "../define-capability";

const lessonSchema = z.object({
  cover: z
    .string()
    .meta({
      description:
        "What stands beside its title: the name of a thin icon, or picture for its own first picture",
    }),
  id: uuidSchema().meta({
    description: "The AcademyCourse id to change its title, and what get_course takes",
  }),
  kind: z
    .enum(AcademyCourseKind)
    .meta({ description: "why the product is worth it, or howTo do something with it" }),
  lessons: z
    .int()
    .meta({ description: "How many it has: more than one is a course, which get_course opens" }),
  placeId: uuidSchema().meta({
    description:
      "The id hide, show, setCourses and a change of topicId or cover take: the lesson in the page's main language, whose place every language follows",
  }),
  title: z.string(),
  topicId: uuidSchema().nullable().meta({ description: "The one of `topics` it's on" }),
  url: z.url().meta({ description: "Its address, which never changes" }),
});

export const getPageLessons = defineCapability({
  command: "page lessons",
  description:
    "The lessons and courses on the company's page, in its order, product by product, with the page's topics and what the company hid. Read it before you change their order, topic or name, or hide one.",
  effect: "read",
  input: z.strictObject({
    language: z
      .string()
      .optional()
      .meta({ description: "One of the page's languages; its main one when left out" }),
  }),
  name: "get_page_lessons",
  open: true,
  output: z.object({
    hidden: z.array(lessonSchema),
    language: z.string(),
    pageId: uuidSchema()
      .nullable()
      .meta({ description: "The BrandPage id setCourses and setTopics take" }),
    products: z.array(
      z.object({ id: uuidSchema(), lessons: z.array(lessonSchema), name: z.string() }),
    ),
    topics: z.array(
      z.object({
        id: uuidSchema().meta({ description: "The BrandTopic id, to change its name" }),
        name: z
          .string()
          .nullable()
          .meta({ description: "null until it's written in this language" }),
      }),
    ),
  }),
  // Installed command lines ask for it here.
  path: "/academy",
  role: "member",
  run: async ({ organizationId, slug }, { language: asked }) => {
    const { languages } = foundRow(
      await db.query.brandSites.findFirst({
        columns: { languages: true },
        where: { organizationId },
      }),
    );

    const [main = "en"] = languages;
    const language = asked ?? main;

    if (!languages.includes(language)) {
      return { message: `The page is in ${languages.join(", ")}.`, status: "invalid" };
    }

    const [{ hidden, products, topics }, page] = await Promise.all([
      readPageOrder({ language, organizationId }),
      db.query.brandPages.findFirst({ columns: { id: true }, where: { language, organizationId } }),
    ]);

    const toLessons = (courses: readonly PlacedCourse[]) =>
      courses.map((course) => ({
        cover: course.iconName ?? OWN_PICTURE,
        id: course.id,
        kind: course.kind,
        lessons: listCourseLessons(course).length,
        placeId: course.placeId,
        title: course.title,
        topicId: course.topicId,
        url: siteUrl({ path: `/${isCourse(course) ? "courses" : "lessons"}/${course.slug}`, slug }),
      }));

    return {
      data: {
        hidden: toLessons(hidden),
        language,
        pageId: page?.id ?? null,
        products: products.map(({ lessons, product }) => ({
          id: product.id,
          lessons: toLessons(lessons),
          name: product.name,
        })),
        topics: topics.map(({ id, name }) => ({ id, name })),
      },
      status: "ok",
    };
  },
  summary: "The courses and lessons on your page, in order",
  title: "Your page's lessons",
});
