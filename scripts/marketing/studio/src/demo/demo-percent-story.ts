import "server-only";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import {
  type DemoLessonStory,
  type DemoStep,
  getPercentTutor,
  toCheckSteps,
} from "./demo-exam-lesson";

export const BIKE_PRICE = { after: 150, before: 200 };

/** The months a chart of a shop's sales runs over. */
const SALES_MONTHS = ["2026-03-01", "2026-04-01", "2026-05-01"];

/** A negative written with the minus sign a subtraction uses, never a hyphen. */
function minus(text: string): string {
  return text.replace("-", "\u2212");
}

/** A worked example and a chart on the same lesson as the question to try: percent change. */
export async function getPercentScreens(): Promise<{ chart: DemoStep; worked: DemoStep }> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const formatting = getFormattingLocale(locale);
  const number = new Intl.NumberFormat(formatting);
  const signed = new Intl.NumberFormat(formatting, { signDisplay: "exceptZero" });

  const percent = new Intl.NumberFormat(formatting, {
    signDisplay: "exceptZero",
    style: "percent",
  });

  const month = (isoDate: string) =>
    formatIsoDate({ isoDate, locale, role: "rowMonth", today: isoDate, year: "never" });

  const price = BIKE_PRICE;
  const change = price.after - price.before;
  const share = change / price.before;
  const sales = { april: 500, march: 400, may: 450 };

  return {
    chart: {
      content: {
        text: t({
          description:
            "A short lesson's explanation on a public page, next to a bar chart of sales by month. Keep the numbers.",
          message:
            "Sales grew from {from} in March to {to} in April: a change of {change}, or {percent}.",
          values: {
            change: signed.format(sales.april - sales.march),
            from: number.format(sales.march),
            percent: percent.format((sales.april - sales.march) / sales.march),
            to: number.format(sales.april),
          },
        }),
        title: t({
          description: "The title of a lesson screen with a chart, on a public page.",
          message: "Reading a change on a chart",
        }),
        visual: {
          axisStart: null,
          categories: SALES_MONTHS.map((isoDate) => month(isoDate)),
          categoryLabel: t({
            description:
              "The label of a chart's axis of months, in an example lesson on a public page.",
            message: "Month",
          }),
          chart: "bar",
          kind: "chart",
          series: [
            {
              name: t({
                description:
                  "The name of a chart's values, sales in a shop, in an example lesson on a public page.",
                message: "Sales",
              }),
              values: [sales.march, sales.april, sales.may],
            },
          ],
          source: null,
          title: t({
            description: "The title of a bar chart in an example lesson on a public page.",
            message: "Sales by month",
          }),
          unit: null,
          valueLabel: t({
            description:
              "The name of a chart's values, sales in a shop, in an example lesson on a public page.",
            message: "Sales",
          }),
        },
      },
      kind: "explanation",
    },
    worked: {
      content: {
        problem: t({
          description:
            "The problem of a worked example in a short lesson on a public page. Keep the numbers.",
          message: "A bike costs {before}. On sale, it costs {after}. What’s the percent change?",
          values: { after: number.format(price.after), before: number.format(price.before) },
        }),
        result: t({
          description: "The answer of a worked example in a short lesson on a public page.",
          message: "The price dropped {percent}.",
          values: {
            percent: new Intl.NumberFormat(formatting, { style: "percent" }).format(-share),
          },
        }),
        steps: [
          {
            text: t({
              description: "A step of a worked example in a short lesson on a public page.",
              message: "Find the change: {after} − {before} = {change}.",
              values: {
                after: number.format(price.after),
                before: number.format(price.before),
                change: minus(number.format(change)),
              },
            }),
          },
          {
            text: t({
              description: "A step of a worked example in a short lesson on a public page.",
              message: "Divide by where it started: {change} ÷ {before} = {share}.",
              values: {
                before: number.format(price.before),
                change: minus(number.format(change)),
                share: minus(number.format(share)),
              },
            }),
          },
          {
            text: t({
              description: "A step of a worked example in a short lesson on a public page.",
              message: "Write it as a percent: {percent}.",
              values: { percent: minus(percent.format(share)) },
            }),
          },
        ],
        title: t({
          description: "The title of a worked example in a short lesson on a public page.",
          message: "Find the percent change",
        }),
      },
      kind: "workedExample",
    },
  };
}

/** A question from an earlier lesson, back in a review. */
export async function getReviewLesson(): Promise<DemoLessonStory> {
  const [t, locale, tutor] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getPercentTutor(),
  ]);

  const number = new Intl.NumberFormat(getFormattingLocale(locale));
  const percent = new Intl.NumberFormat(getFormattingLocale(locale), { style: "percent" });
  const price = 40;
  const rise = 0.1;

  return {
    steps: toCheckSteps([
      {
        feedback: [
          t({
            description: "Why an answer is right, in an example review question on a public page.",
            message: "Right: {rise} of {price} is {change}, so it’s {price} + {change}.",
            values: {
              change: number.format(price * rise),
              price: number.format(price),
              rise: percent.format(rise),
            },
          }),
          t({
            description: "Why an answer is wrong, in an example review question on a public page.",
            message: "That adds {rise} as a number. Take {rise} of the price first.",
            values: { rise: percent.format(rise) },
          }),
          t({
            description: "Why an answer is wrong, in an example review question on a public page.",
            message: "That’s the rise alone. Add it to the price.",
          }),
        ],
        options: [
          number.format(price * (1 + rise)),
          number.format(price + rise * 100),
          number.format(price * rise),
        ],
        question: t({
          description:
            "An example review question on a public page, from an earlier lesson on percents.",
          message: "A shirt costs {price} and its price goes up {rise}. What does it cost now?",
          values: { price: number.format(price), rise: percent.format(rise) },
        }),
      },
    ]),
    title: t({
      description:
        "[noun] The title of a review session in an example study plan on a public page.",
      id: "exampleReviewTitle",
      message: "Review",
    }),
    tutor,
  };
}
