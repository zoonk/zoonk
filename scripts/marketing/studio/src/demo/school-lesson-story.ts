import "server-only";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory, getExamLesson } from "./demo-exam-lesson";

const MIX = { blue: 8, start: 5, yellow: 12 };

/** A student's lesson on ratios: move the yellow until a bigger batch is the same green. */
export async function getPaintLesson(): Promise<DemoLessonStory> {
  const [t, { tutor }] = await Promise.all([getExtracted("schoolDemo"), getExamLesson()]);
  const perCup = MIX.yellow / MIX.blue;

  const prompt = t("Add yellow until each cup of blue has {amount} cups of yellow.", {
    amount: String(perCup),
  });

  return {
    steps: [
      {
        content: {
          check: {
            answer: perCup,
            explanation: t(
              "2 cups of blue take 3 of yellow, so 8 take 12. Both grow by the same number of times.",
            ),
            inputs: [{ name: "yellow", value: MIX.yellow }],
            kind: "numeric",
            output: "each",
            question: prompt,
            tolerance: { kind: "absolute", value: 0.01 },
          },
          fields: {
            outputs: [
              {
                formula: `yellow / ${MIX.blue}`,
                id: "each",
                label: t("Yellow for each cup of blue"),
              },
            ],
            variables: [
              {
                initial: MIX.start,
                label: t("Cups of yellow"),
                max: 16,
                min: 1,
                name: "yellow",
                step: 1,
              },
            ],
          },
          practice: {
            bridge: {
              text: t(
                "A small mix has 2 cups of blue and 3 of yellow. Yours has 8 cups of blue. How much yellow keeps the same green?",
              ),
              title: t("Paint that matches"),
            },
            hints: [
              { text: t("Move the slider to add yellow.") },
              { text: t("8 is four times 2.") },
            ],
          },
          prompt,
          template: "formulaModel",
        },
        kind: "activity",
      },
    ],
    title: t("Paint that matches"),
    tutor,
  };
}
