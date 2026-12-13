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
    tutor: {
      deeper: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "`JOIN` keeps only the rows that find a match, so a customer who never ordered drops out. To keep every customer, put customers first and use `LEFT JOIN`: their orders show up empty.",
      }),
      example: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "Say you have `books` and `authors`. `JOIN authors ON authors.id = books.author_id` puts each book's author next to its title.",
      }),
      simpler: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "`JOIN` puts two tables side by side and lines up the rows that belong together. `ON` says how to tell: an order's `customer_id` is the same as its customer's `id`.",
      }),
    },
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
    tutor: {
      deeper: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "First customers come from trust more than reach. Ask the first few **who else** has the same need and where they look for help. Each answer shows you the next place to be.",
      }),
      example: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "A dog walker starts with the neighbors on their street, puts a note up at the vet and asks each happy owner to tell one friend. Soon most new clients come from those friends.",
      }),
      simpler: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "Most first customers already know you or someone close to you. So start where people already see you: friends, a local fair, the social media you already use.",
      }),
    },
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
    tutor: {
      deeper: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "Send light through two slits one particle at a time and it still builds stripes, the way waves do. Yet each particle lands on **one spot**, the way particles do. So light is both.",
      }),
      example: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "Electrons do it too. Fired through two slits, they build the same stripes as light, even though each electron lands as a single dot.",
      }),
      simpler: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "Light spreads out like a wave while it travels, and arrives in tiny packets like a particle when it hits something. It shows one side or the other depending on how you look.",
      }),
    },
  };
}

/** A review of the linear algebra plan's first lesson: a system's first equation as a matrix row. */
export async function getMatrixReviewLesson(): Promise<DemoLessonStory> {
  const t = await getExtracted("marketing");

  return {
    steps: toCheckSteps([
      {
        feedback: [
          t({
            description:
              "Why an answer is right, in an example linear algebra review question on a public page.",
            message: "Right: a row holds one equation's numbers, x's, then y's, then the answer.",
          }),
          t({
            description:
              "Why an answer is wrong, in an example linear algebra review question on a public page.",
            message: "That takes x from both equations. A row holds one equation.",
          }),
          t({
            description:
              "Why an answer is wrong, in an example linear algebra review question on a public page.",
            message: "That's the first equation backwards. Keep x, then y, then the answer.",
          }),
        ],
        options: ["(1, 2, 5)", "(1, 3, 5)", "(5, 2, 1)"],
        question: t({
          description:
            "An example review question on a public page, from an earlier lesson on writing a system of equations as a matrix. Keep the equations as written.",
          message: "x + 2y = 5 and 3x − y = 4. What is the first row of their matrix?",
        }),
      },
    ]),
    title: t({
      description:
        "[noun] The title of a review session in an example study plan on a public page.",
      id: "exampleReviewTitle",
      message: "Review",
    }),
    tutor: {
      deeper: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "Each row is one equation and each column one unknown, so the last column holds the answers. Row reduction then works on the rows the way you'd work on the equations.",
      }),
      example: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message: "Take 2x + y = 7. Its row is **(2, 1, 7)**: 2 for x, 1 for y, and the answer, 7.",
      }),
      simpler: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "Write down only the numbers of each equation, in the same order every time: x's number, y's number, then the answer.",
      }),
    },
  };
}
