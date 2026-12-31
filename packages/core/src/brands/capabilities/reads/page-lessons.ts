import "server-only";
import { db, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { OWN_PICTURE } from "../../lessons/cover-drawings";
import { type PlacedCourse, readPageOrder } from "../../lessons/page-order";
import { siteUrl } from "../../sites/site-url";
import { defineCapability } from "../define-capability";

const lessonSchema = z.object({
  cover: z
    .string()
    .meta({
      description:
        "The small picture beside its title: the name of a drawing, or picture for its own first one",
    }),
  id: uuidSchema().meta({
    description: "The AcademyCourse id to change its title, and what get_course takes",
  }),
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
    "The lessons on the company's page, in its order: product by product, why it's worth it and then how to use it, with the page's topics and the lessons the company hid. Read it before you change their order, topic or name, or hide one.",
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
      z.object({
        howTo: z.array(lessonSchema),
        id: uuidSchema(),
        name: z.string(),
        why: z.array(lessonSchema),
      }),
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
      courses.map(({ drawingName, id, placeId, slug: address, title, topicId }) => ({
        cover: drawingName ?? OWN_PICTURE,
        id,
        placeId,
        title,
        topicId,
        url: siteUrl({ path: `/lessons/${address}`, slug }),
      }));

    return {
      data: {
        hidden: toLessons(hidden),
        language,
        pageId: page?.id ?? null,
        products: products.map(({ howTo, product, why }) => ({
          howTo: toLessons(howTo),
          id: product.id,
          name: product.name,
          why: toLessons(why),
        })),
        topics: topics.map(({ id, name }) => ({ id, name })),
      },
      status: "ok",
    };
  },
  summary: "The lessons on your page, in order",
  title: "Your page's lessons",
});
