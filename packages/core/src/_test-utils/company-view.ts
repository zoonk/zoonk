import { asc, db, foundRow } from "@zoonk/db";
import { getAcademy } from "../brands/academy/get-academy";
import { PRODUCT_ORDER } from "../brands/products/product-order";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { type CompanyWorld } from "./company-world";

/** What people can see of a company's content, without ids or dates, to compare before and after. */
export async function readCompanyView({ organizationId }: Pick<CompanyWorld, "organizationId">) {
  const [shown, organization, courses, products, documents, openings, items, problems] =
    await Promise.all([
      getAcademy({ language: "en", organizationId }),
      db.query.organizations
        .findFirst({
          columns: { links: true, name: true },
          where: { id: organizationId },
          with: {
            brandPages: { columns: { example: true, line: true }, orderBy: { language: "asc" } },
            brandSite: { columns: { color: true, languages: true } },
            // One without a course too, which only the team sees.
            brandTopics: {
              columns: {},
              orderBy: { position: "asc" },
              with: { words: { columns: { language: true, name: true } } },
            },
          },
        })
        .then(foundRow),
      db.query.courses.findMany({
        columns: { title: true },
        orderBy: { title: "asc" },
        where: { archivedAt: { isNull: true }, isPublished: true, organizationId },
        with: {
          courseChapters: {
            columns: {},
            orderBy: { position: "asc" },
            with: {
              chapter: {
                columns: { title: true },
                with: {
                  lessons: {
                    columns: {},
                    orderBy: { position: "asc" },
                    with: {
                      lesson: {
                        columns: { title: true },
                        with: {
                          skills: {
                            columns: {},
                            orderBy: { skillId: "asc" },
                            with: { skill: { columns: { description: true, name: true } } },
                          },
                          steps: {
                            columns: { content: true, mediaAssetId: true },
                            orderBy: { position: "asc" },
                            where: CURRENT_STEPS,
                            with: {
                              answerExplanations: { columns: { explanation: true } },
                              sharedTutorAnswers: { columns: { answer: true, suggestion: true } },
                              tutorFigures: { columns: { content: true, form: true } },
                            },
                          },
                        },
                      },
                    },
                  },
                  mindMap: { columns: { imageUrl: true, structure: true } },
                },
              },
            },
          },
        },
      }),
      db.query.products.findMany({
        columns: { description: true, imageUrl: true, name: true },
        orderBy: PRODUCT_ORDER,
        where: { archivedAt: { isNull: true }, organizationId },
        with: {
          uses: {
            columns: {},
            orderBy: { position: "asc" },
            with: {
              topic: { columns: {}, with: { words: { columns: { name: true } } } },
              words: { columns: { language: true, line: true, title: true } },
            },
          },
          words: { columns: { about: true, language: true, line: true } },
        },
      }),
      db.query.brandDocuments.findMany({
        columns: { title: true },
        orderBy: { title: "asc" },
        where: { archivedAt: { isNull: true }, organizationId },
      }),
      db.query.brandOpenings.findMany({
        columns: { title: true },
        orderBy: { title: "asc" },
        where: { organizationId, status: "open" },
        with: {
          lines: {
            columns: { section: true },
            orderBy: (row) => [asc(row.section), asc(row.position)],
            with: { skills: { columns: { skillId: true } }, words: { columns: { text: true } } },
          },
        },
      }),
      db.query.items.findMany({
        columns: { content: true },
        orderBy: { id: "asc" },
        where: { organizationId, retiredAt: { isNull: true } },
      }),
      db.query.brandProblems.findMany({
        columns: { title: true },
        orderBy: { title: "asc" },
        where: { NOT: { course: { archivedAt: { isNotNull: true } } }, organizationId },
        with: { mergedInto: { columns: { title: true } } },
      }),
    ]);

  const topicOf = new Map(shown.topics.map(({ id, name }) => [id, name]));

  const onPage = shown.courses.map(({ lessons, line, title, topicId }) => [
    title,
    line,
    lessons,
    topicOf.get(topicId ?? "") ?? null,
  ]);

  return { courses, documents, items, onPage, openings, organization, problems, products };
}
