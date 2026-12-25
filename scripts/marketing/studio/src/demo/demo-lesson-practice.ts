import "server-only";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { practiceOf } from "@zoonk/player/preview/preview-steps";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { formatWithUnit } from "@zoonk/utils/math-answer";
import { getExtracted } from "next-intl/server";
import { type DemoLessonStory, getExamLesson } from "./demo-exam-lesson";
import { getCustomersLesson } from "./demo-lesson-stories";
import { BIKE_PRICE } from "./demo-percent-story";

const SALE = { discount: 30, price: 140 };

export async function getDiscountLesson(): Promise<DemoLessonStory> {
  const [t, locale, { title, tutor }] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExamLesson(),
  ]);

  const question = t("The bike costs {price}. What do you pay with {discount} off?", {
    discount: formatWithUnit({ locale, unit: "%", value: SALE.discount }),
    price: String(BIKE_PRICE.before),
  });

  return {
    steps: [
      {
        content: {
          check: {
            answer: SALE.price,
            explanation: t("A 30% discount takes 60 off the original price of 200, leaving 140."),
            inputs: [{ name: "discount", value: SALE.discount }],
            kind: "numeric",
            output: "price",
            question,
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
          practice: practiceOf(question),
          prompt: question,
          template: "formulaModel",
        },
        kind: "activity",
      },
    ],
    title,
    turn: { at: String(SALE.discount), id: "set:discount" },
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

  const prompt = t("Split {total} between a stall and ads.", { total });

  return {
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
          practice: practiceOf(prompt),
          prompt,
          template: "sheet",
        },
        kind: "activity",
      },
    ],
    title: t("Finding your first customers"),
    turn: { id: "tool" },
    tutor,
  };
}
