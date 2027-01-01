import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { formatMoney } from "@zoonk/utils/currency";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";

/** What an exam's job pays, in words, as its notice says it; null when it doesn't. */
export async function readExamPay({ pay }: Pick<ExamPage, "pay">): Promise<string | null> {
  if (!pay) {
    return null;
  }

  const [t, locale] = await Promise.all([getExtracted("marketing"), lang()]);
  const values = { amount: formatMoney(pay.amount, pay.currency, locale) };

  const words = {
    hour: t({
      description: "[pay] What a job pays, such as “$22.40 an hour”.",
      message: "{amount} an hour",
      values,
    }),
    month: t({
      description: "[pay] What a job pays, such as “$4,120 a month”.",
      message: "{amount} a month",
      values,
    }),
    week: t({
      description: "[pay] What a job pays, such as “$910 a week”.",
      message: "{amount} a week",
      values,
    }),
    year: t({
      description: "[pay] What a job pays, such as “$49,500 a year”.",
      message: "{amount} a year",
      values,
    }),
  };

  return words[pay.per];
}
