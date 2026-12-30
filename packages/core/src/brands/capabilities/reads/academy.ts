import "server-only";
import { db, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type TeamCourse, readTeamAcademy } from "../../academy/read-team-academy";
import { siteUrl } from "../../sites/site-url";
import { defineCapability } from "../define-capability";

const courseSchema = z.object({
  id: uuidSchema().meta({
    description: "The AcademyCourse id to change its title or line, and what get_course takes",
  }),
  line: z.string(),
  placeId: uuidSchema().meta({
    description:
      "The id hide, show, setCourses and a change of topicId take: the course in the page's main language, whose place every language follows",
  }),
  title: z.string(),
  url: z.url().meta({ description: "Its address, which never changes" }),
});

export const getAcademyPage = defineCapability({
  command: "page lessons",
  description:
    "The lessons on the company's page, in its order: why its products are worth it, by topic, then how to use each product, and the ones the company hid. Each is a course here, with one lesson as a rule. Read it before changing their order, topic, name or whether they show.",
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
    hidden: z.array(courseSchema),
    howTo: z.array(
      z.object({ courses: z.array(courseSchema), product: z.string(), productId: uuidSchema() }),
    ),
    language: z.string(),
    noTopic: z.array(courseSchema).meta({ description: "Ideas on no topic yet" }),
    pageId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The BrandPage id setCourses and setTopics take. Ideas are one list, whichever topic each is on",
      }),
    topics: z.array(
      z.object({
        courses: z.array(courseSchema),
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

    const [{ hidden, howTo, loose, topics }, page] = await Promise.all([
      readTeamAcademy({ language, organizationId }),
      db.query.brandPages.findFirst({ columns: { id: true }, where: { language, organizationId } }),
    ]);

    const toCourse = ({ id, line, placeId, slug: address, title }: TeamCourse) => ({
      id,
      line,
      placeId,
      title,
      url: siteUrl({ path: `/lessons/${address}`, slug }),
    });

    const toCourses = (courses: readonly TeamCourse[]) => courses.map((course) => toCourse(course));

    return {
      data: {
        hidden: toCourses(hidden),
        howTo: howTo.map(({ courses, product }) => ({
          courses: toCourses(courses),
          product: product.name,
          productId: product.id,
        })),
        language,
        noTopic: toCourses(loose),
        pageId: page?.id ?? null,
        topics: topics.map(({ courses, id, name }) => ({ courses: toCourses(courses), id, name })),
      },
      status: "ok",
    };
  },
  summary: "The lessons on your page, in order",
  title: "Your page's lessons",
});
