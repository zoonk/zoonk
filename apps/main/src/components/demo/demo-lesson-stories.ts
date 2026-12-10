import "server-only";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory, toCheckSteps } from "./demo-exam-lesson";

/** Where an example business's first customers found it. */
const FOUND_BY = { fair: 4, friends: 12, social: 7 };

/** A query that matches two tables, and the rows it returns. */
export async function getSqlLesson(): Promise<DemoLessonStory> {
  const t = await getExtracted("marketing");

  const intro = t({
    description:
      "A short lesson's explanation on a public page, before an SQL query that joins two tables and its result. Keep `JOIN` as written.",
    message: "`JOIN` matches each order to the customer who placed it:",
  });

  const output = t({
    description:
      "A sentence after a table of rows an SQL query returned, in a lesson on a public page.",
    message: "Every order now has its customer's name next to it.",
  });

  const query = [
    "```sql",
    "SELECT customers.name, orders.total",
    "FROM orders",
    "JOIN customers ON customers.id = orders.customer_id;",
    "```",
  ].join("\n");

  const rows = [
    "| name | total |",
    "| --- | --- |",
    "| Ana | 120 |",
    "| Ben | 45 |",
    "| Ana | 80 |",
  ].join("\n");

  return {
    steps: [
      {
        content: {
          text: [intro, query, rows, output].join("\n\n"),
          title: t({
            description:
              "The heading of one screen in an example SQL lesson on a public page: joining two tables on the column they share.",
            message: "Join on the column they share",
          }),
        },
        kind: "explanation",
      },
    ],
    title: t({
      description: "A lesson's title in an example study plan on a public page.",
      message: "Matching rows from two tables",
    }),
  };
}

/** Where a new business's first customers came from: the lesson the business plan is on. */
export async function getCustomersLesson(): Promise<DemoLessonStory> {
  const t = await getExtracted("marketing");

  const channel = {
    fair: t({
      description:
        "Where an example small business's customers found it, on a chart in a lesson on a public page.",
      message: "Local fair",
    }),
    friends: t({
      description:
        "Where an example small business's customers found it, on a chart in a lesson on a public page.",
      message: "Friends",
    }),
    social: t({
      description:
        "Where an example small business's customers found it, on a chart in a lesson on a public page.",
      message: "Social media",
    }),
  };

  return {
    steps: [
      {
        content: {
          text: t({
            description:
              "A short lesson's explanation on a public page, next to a bar chart of where a business's first customers came from.",
            message:
              "Most first customers came from people who already knew the owner. Start where people already trust you.",
          }),
          title: t({
            description:
              "The heading of one screen in an example business lesson on a public page, over a bar chart of where a new business's first customers came from.",
            message: "Where first customers come from",
          }),
          visual: {
            axisStart: null,
            categories: [channel.friends, channel.social, channel.fair],
            categoryLabel: t({
              description:
                "The label of a chart's axis, where customers came from, in a lesson on a public page.",
              message: "Where they came from",
            }),
            chart: "bar",
            kind: "chart",
            series: [
              {
                name: t({
                  description:
                    "The name of a chart's values, a business's first customers, in a lesson on a public page.",
                  message: "First customers",
                }),
                values: [FOUND_BY.friends, FOUND_BY.social, FOUND_BY.fair],
              },
            ],
            source: null,
            title: t({
              description: "The title of a bar chart in an example lesson on a public page.",
              message: "How the first 23 customers found the business",
            }),
            unit: null,
            valueLabel: t({
              description:
                "The name of a chart's values, a business's first customers, in a lesson on a public page.",
              message: "First customers",
            }),
          },
        },
        kind: "explanation",
      },
    ],
    title: t({
      description: "A lesson's title in an example study plan on a public page.",
      message: "Where they already look",
    }),
  };
}

/** A question on a lesson's idea, asked the way the plan's curious learner would wonder it. */
export async function getLightLesson(): Promise<DemoLessonStory> {
  const t = await getExtracted("marketing");

  return {
    steps: toCheckSteps([
      {
        feedback: [
          t({
            description:
              "Why an answer is right, in an example lesson about light on a public page.",
            message: "Right: it spreads like a wave, and it arrives in packets like a particle.",
          }),
          t({
            description:
              "Why an answer is wrong, in an example lesson about light on a public page.",
            message: "It does spread like a wave, but it also arrives in packets.",
          }),
          t({
            description:
              "Why an answer is wrong, in an example lesson about light on a public page.",
            message: "It does arrive in packets, but it also spreads like a wave.",
          }),
        ],
        options: [
          t({
            description: "An answer to an example question about light on a public page.",
            message: "Both, depending on how you look",
          }),
          t({
            description: "An answer to an example question about light on a public page.",
            message: "Only a wave",
          }),
          t({
            description: "An answer to an example question about light on a public page.",
            message: "Only a particle",
          }),
        ],
        question: t({
          description: "An example question in a short lesson about light, on a public page.",
          message: "Is light a wave or a particle?",
        }),
      },
    ]),
    title: t({
      description: "A lesson's title in an example study plan on a public page.",
      message: "Both at once",
    }),
  };
}
