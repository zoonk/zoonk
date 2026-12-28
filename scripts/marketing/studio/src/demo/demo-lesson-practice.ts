import "server-only";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory, getExamLesson } from "./demo-exam-lesson";
import { BIKE_PRICE } from "./demo-percent-story";

const SALE = { discount: 30, price: 140 };

export async function getDiscountLesson(): Promise<DemoLessonStory> {
  const [t, { title, tutor }] = await Promise.all([getExtracted("marketing"), getExamLesson()]);
  const prompt = t("Set the discount so the bike costs {price}.", { price: String(SALE.price) });

  return {
    presses: 1,
    steps: [
      {
        content: {
          check: {
            answer: SALE.price,
            explanation: t("A 30% discount takes 60 off the original price of 200, leaving 140."),
            inputs: [{ name: "discount", value: SALE.discount }],
            kind: "numeric",
            output: "price",
            question: prompt,
            tolerance: { kind: "absolute", value: 0.01 },
          },
          fields: {
            outputs: [
              {
                formula: `${BIKE_PRICE.before} * (1 - discount / 100)`,
                id: "price",
                label: t("Sale price"),
              },
            ],
            variables: [
              {
                initial: 10,
                label: t("Discount"),
                max: 50,
                min: 0,
                name: "discount",
                step: 5,
                unit: "%",
              },
            ],
          },
          practice: {
            bridge: {
              text: t(
                "The bike normally costs 200. You have 140. Find the discount that brings the price down to your budget.",
              ),
              title: t("Your turn at the bike shop"),
            },
            hints: [
              { text: t("Move the slider to change the discount.") },
              { text: t("If the bike still costs too much, try a bigger discount.") },
            ],
          },
          prompt,
          template: "formulaModel",
        },
        kind: "activity",
      },
    ],
    title,
    tutor,
  };
}
