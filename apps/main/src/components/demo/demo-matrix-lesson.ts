import "server-only";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory, toCheckSteps } from "./demo-exam-lesson";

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
            message: "Right: a row holds one equation’s numbers, x’s, then y’s, then the answer.",
          }),
          t({
            description:
              "Why an answer is wrong, in an example linear algebra review question on a public page.",
            message: "That takes x from both equations. A row holds one equation.",
          }),
          t({
            description:
              "Why an answer is wrong, in an example linear algebra review question on a public page.",
            message: "That’s the first equation backwards. Keep x, then y, then the answer.",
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
      comparison: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "A comparison: a matrix row is like a line on a receipt, with the same columns in the same order every time: x’s number, y’s number, then the answer. Where it stops matching: a receipt only adds its lines, while row reduction also subtracts rows and multiplies them by numbers.",
      }),
      deeper: t({
        description:
          "An example answer from the study buddy beside an example lesson on a public page. Markdown is allowed.",
        message:
          "Each row is one equation and each column one unknown, so the last column holds the answers. Row reduction then works on the rows the way you’d work on the equations.",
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
          "Write down only the numbers of each equation, in the same order every time: x’s number, y’s number, then the answer.",
      }),
    },
  };
}
