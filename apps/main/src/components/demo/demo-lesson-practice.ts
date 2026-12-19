import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory, getExamLesson } from "./demo-exam-lesson";
import { getCustomersLesson } from "./demo-lesson-stories";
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
          data: { isExample: true },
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

const BUDGET = { max: 300, min: 0, step: 25 };

export async function getBudgetLesson(): Promise<DemoLessonStory> {
  const [t, locale, { tutor }] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getCustomersLesson(),
  ]);

  const currency = locale === "pt" ? "BRL" : "USD";

  const total = new Intl.NumberFormat(getFormattingLocale(locale), {
    currency,
    maximumFractionDigits: 0,
    style: "currency",
  }).format(BUDGET.max);

  return {
    presses: 1,
    steps: [
      {
        content: {
          check: {
            explanation: t(
              "A bigger stall gives you more room to show your cakes. Spending more on ads can bring more people to your stall.",
            ),
            kind: "explore",
          },
          fields: {
            rows: [
              { edit: BUDGET, id: "stall", initial: 100, label: t("Market stall") },
              { edit: BUDGET, id: "ads", initial: 50, label: t("Ads") },
            ],
            total: BUDGET.max,
            unit: currency,
          },
          practice: {
            bridge: {
              text: t(
                "You’re selling cakes at a local fair. Decide how much to spend on a stall and how much to spend on ads. There’s no single right answer.",
              ),
              title: t("Your first market stall"),
            },
            hints: [
              { text: t("Use plus and minus to change either amount.") },
              { text: t("The gap in the bar shows how much you have left to spend.") },
            ],
          },
          prompt: t("Split {total} between a stall and ads.", { total }),
          template: "sheet",
        },
        kind: "activity",
      },
    ],
    title: t("Finding your first customers"),
    tutor,
  };
}
