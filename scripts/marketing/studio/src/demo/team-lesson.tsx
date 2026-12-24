import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory } from "./demo-exam-lesson";
import { DemoHost } from "./demo-host";
import { DemoLesson } from "./demo-lesson";
import { getLessonTutor } from "./demo-tutor-story";

const SALES = [
  { discount: 0.15, paid: 408, price: 480 },
  { discount: 0.1, paid: 180, price: 200 },
];

/** A lesson of ours for the office: a formula somebody writes, checked by the player's own sheet. */
async function getFormulaLesson(): Promise<DemoLessonStory> {
  const t = await getExtracted("teamDemo");
  const title = t("Excel for everyday work");

  return {
    steps: [
      {
        content: {
          check: {
            explanation: t("The customer pays the price minus the discount: {formula}.", {
              formula: "A2*(1-B2)",
            }),
            kind: "interaction",
          },
          fields: {
            examples: SALES.map(({ discount, paid, price }) => ({
              inputs: [
                { name: "A2", value: price },
                { name: "B2", value: discount },
              ],
              output: paid,
            })),
            hints: [
              { hint: t("That’s only the discount. Take it from the price."), mistake: "A2*B2" },
            ],
            mode: "formula",
            solution: "A2*(1-B2)",
            task: t(
              "{price} is the price and {discount} the discount. What does the customer pay?",
              { discount: "B2", price: "A2" },
            ),
            tolerance: { kind: "absolute", value: 0.01 },
          },
          practice: {
            bridge: {
              text: t("You sent a quote for 40 beds. Now each one gets a discount."),
              title,
            },
            hints: [{ text: t("Start with the price.") }],
          },
          prompt: t("Write the formula for {cell}.", { cell: "C2" }),
          template: "patternTester",
        },
        kind: "activity",
      },
    ],
    title,
    tutor: {
      deeper: t(
        "The percentage is a part of the price, so the price has to be in both halves: the whole price, minus that part of it.",
      ),
      example: t(
        "A {price} chair with {share} off: {price} minus {part} is {paid}. The same as {price} times {rest}.",
        { paid: "180", part: "20", price: "200", rest: "0.9", share: "10%" },
      ),
      simpler: t("First find the discount in money. Then take it from the price."),
    },
  };
}

/** A company's space has no character in it, so its help button is a plain one. */
const PLAIN_HELP = `
  [data-slot="demo"] svg[data-slot="buddy"] { visibility: hidden; }
  [data-slot="demo"] :has(> svg[data-slot="buddy"]) { position: relative; }
  [data-slot="demo"] :has(> svg[data-slot="buddy"])::after { content: "?"; position: absolute; inset: 0; display: grid; place-items: center; font-weight: 600; }
`;

export async function FormulaLesson() {
  const [locale, lesson] = await Promise.all([getAppLocale(), getFormulaLesson()]);

  return (
    <DemoHost fullScreen>
      <style>{PLAIN_HELP}</style>
      <DemoLesson
        answered
        back="#"
        finished={null}
        language={getFormattingLocale(locale)}
        lesson={lesson}
        tutor={await getLessonTutor(lesson.tutor)}
      />
    </DemoHost>
  );
}
