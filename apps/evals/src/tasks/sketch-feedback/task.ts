import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import { type SketchEvidence, inspectSketch } from "@zoonk/ai/tasks/grading/sketch-feedback";
import sharp from "sharp";
import { type Drawing, TEST_CASES } from "./test-cases";

async function render({ surface, language, lines }: Drawing) {
  const path = `<path d="${lines}" stroke="#242126" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="6" transform="${language === "en" ? "translate(512 0) scale(-1 1)" : "rotate(3 256 256)"}"/>`;

  if (surface === "photo" || surface === "blurred") {
    // Jan Kahánek, CC0, https://commons.wikimedia.org/wiki/File:A_notebook.jpg
    const page = Buffer.from(
      `<svg width="720" height="480" xmlns="http://www.w3.org/2000/svg"><g transform="translate(207 53) rotate(-11) scale(.42 .37)">${path}</g></svg>`,
    );

    const photo = await sharp("datasets/images/sketch-feedback/notebook.jpg")
      .composite([{ input: page }])
      .jpeg()
      .toBuffer();

    const small = sharp(photo).resize(512);
    return (surface === "blurred" ? small.blur(16) : small).jpeg().toBuffer();
  }

  const photo = `<rect width="512" height="512" fill="#906843"/><rect x="26" y="85" width="456" height="350" fill="#493219"/><g transform="rotate(-8 256 256)"><rect x="32" y="64" width="448" height="372" fill="#f6efdc"/><g transform="translate(88,84) scale(.67)">${path}</g></g><circle cx="495" cy="21" r="78" fill="#ede9dc"/><circle cx="495" cy="21" r="62" fill="#362216"/><path stroke="#f4b828" stroke-width="18" d="M12 451L288 501"/><text x="45" y="120" fill="#666">OK</text>`;

  return sharp(
    Buffer.from(
      `<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" fill="white"/>${surface === "paper" ? photo : path}</svg>`,
    ),
  )
    .jpeg()
    .toBuffer();
}

export const sketchFeedbackTask: Task<Drawing, SketchEvidence, SketchEvidence> = {
  description: "Find the taught relations in a freehand drawing or a paper sketch.",
  generate: async (input) => inspectSketch({ ...input, image: await render(input) }),
  id: "sketch-feedback",
  name: "Sketch feedback",
  priorities: {
    distribution: "private",
    first: "quality",
    reads: "A learner sees which relation to change.",
    reason: "A missed gap or an invented feature teaches the wrong construction.",
    waits: "The learner waits on the result screen.",
  },
  score: ({ output, testCase }) => {
    const actual = JSON.parse(output) as SketchEvidence;
    const expected = testCase.expected;

    const good =
      actual.subject === expected?.subject &&
      JSON.stringify(actual.present) === JSON.stringify(expected.present);

    return createFixedScore({
      conclusion: `Expected ${JSON.stringify(expected)}, received ${output}`,
      score: good ? 10 : 2,
    });
  },
  testCases: TEST_CASES,
};
