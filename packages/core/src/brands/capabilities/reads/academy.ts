import "server-only";
import { db, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type CourseList, readTeamAcademy } from "../../academy/read-team-academy";
import { siteUrl } from "../../sites/site-url";
import { defineCapability } from "../define-capability";

const courseSchema = z.object({
  id: uuidSchema().meta({
    description: "The AcademyCourse id to change its title or line, and what get_course takes",
  }),
  line: z.string(),
  placeId: uuidSchema().meta({
    description:
      "The id hide, show and setCourses take: the course in the page's main language, whose place every language follows",
  }),
  title: z.string(),
  url: z.url().meta({ description: "Its address, which never changes" }),
});

const listSchema = z.object({
  courses: z.array(courseSchema),
  groupId: uuidSchema().meta({
    description: "The AcademyShelf id. setCourses orders one list at a time",
  }),
  product: z.string(),
  productId: uuidSchema(),
});

export const getAcademyPage = defineCapability({
  command: "academy",
  description:
    "The courses on the company's page in the page's order: a group for each kind of customer, how to use each product after the group it's for, a few first courses together at the end, and the ones the company hid. Read it before changing their order, words or whether they show.",
  effect: "read",
  input: z.strictObject({
    language: z
      .string()
      .optional()
      .meta({ description: "One of the page's languages; its main one when left out" }),
  }),
  name: "get_academy",
  output: z.object({
    firstCourses: z
      .array(listSchema)
      .meta({ description: "Under “Get started”: how to use a product with one or two courses" }),
    groups: z.array(
      z.object({
        courses: z.array(listSchema),
        howTo: z.array(listSchema).meta({ description: "A numbered list for each product" }),
        id: uuidSchema().meta({ description: "The AcademyShelf id, to change its name" }),
        name: z.string().nullable(),
      }),
    ),
    hidden: z.array(courseSchema),
    language: z.string(),
  }),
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

    const { firstCourses, hidden, shelves } = await readTeamAcademy({ language, organizationId });

    const toCourse = ({
      id,
      line,
      placeId,
      slug: address,
      title,
    }: CourseList["courses"][number]) => ({
      id,
      line,
      placeId,
      title,
      url: siteUrl({ path: `/courses/${address}`, slug }),
    });

    const toList = ({ courses, product, shelfId }: CourseList) => ({
      courses: courses.map((course) => toCourse(course)),
      groupId: shelfId,
      product: product.name,
      productId: product.id,
    });

    return {
      data: {
        firstCourses: firstCourses.map((list) => toList(list)),
        groups: shelves.map(({ courses, guides, id, title }) => ({
          courses: courses.map((list) => toList(list)),
          howTo: guides.flatMap(({ lists }) => lists.map((list) => toList(list))),
          id,
          name: title,
        })),
        hidden: hidden.map((course) => toCourse(course)),
        language,
      },
      status: "ok",
    };
  },
  summary: "The courses on your page, in order",
  title: "Your page's courses",
});
