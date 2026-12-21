import { createFixedScore } from "@/lib/score";
import { type Task } from "@/lib/types";
import { readPictureChoices } from "@zoonk/ai/tasks/images/image-choice";
import sharp from "sharp";
import { type ChoiceExpected, type ChoiceInput, TEST_CASES } from "./test-cases";

async function disk(shadow: number) {
  const edge = shadow < 0 ? 18 : 302;

  const shade =
    shadow === 0
      ? ""
      : `<path fill="#242a35" d="M160 42 A118 118 0 0 ${shadow < 0 ? 0 : 1} 160 278 Q${shadow === 2 ? 160 : edge} 160 160 42"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><rect width="320" height="320" fill="#161d29"/><circle cx="160" cy="160" r="118" fill="#efede3"/><g fill="#a0a6ac"><ellipse cx="115" cy="110" rx="34" ry="24"/><circle cx="205" cy="142" r="25"/><circle cx="123" cy="190" r="16"/></g>${shade}</svg>`;
  return { data: await sharp(Buffer.from(svg)).png().toBuffer(), mediaType: "image/png" };
}

async function particles(arrangement: "mixed" | "paired" | "separate") {
  const rows = [70, 160, 250].map((y, index) => {
    const together = arrangement === "paired" || (arrangement === "mixed" && index === 1);
    const gap = together ? 30 : 86;

    return [160 - gap, 160 + gap]
      .map((x) => `<circle cx="${x}" cy="${y}" r="30" fill="#085985"/>`)
      .join("");
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><rect width="320" height="320" fill="white"/>${rows.join("")}</svg>`;
  return { data: await sharp(Buffer.from(svg)).png().toBuffer(), mediaType: "image/png" };
}

type Output = Awaited<ReturnType<typeof readPictureChoices>>["data"];

export const imageChoiceTask: Task<ChoiceInput, Output, ChoiceExpected> = {
  description: "Answer a visual check from shuffled drawings alone.",
  generate: async ({ question, model, reasoning, useFallback, ...input }) =>
    readPictureChoices({
      images: await Promise.all(
        "particles" in input ? input.particles.map(particles) : input.shadows.map(disk),
      ),
      model,
      question,
      reasoning,
      useFallback,
    }),
  id: "image-choice",
  name: "Picture choices",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code releases all drawings together.",
    reason: "An ambiguous set can mark a sound observation wrong.",
    waits: "The learner can already use descriptions.",
  },
  score: ({ output, testCase }) => {
    const { pick, feature } = JSON.parse(output) as Output;
    const expected = testCase.expected?.pick;

    return createFixedScore({
      conclusion: `Expected ${expected}, picked ${pick}. ${feature}`,
      score: expected === pick && feature.trim() ? 10 : 6,
    });
  },
  testCases: TEST_CASES,
};
