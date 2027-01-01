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
      description:
        "[pay] Beside an exam's name: what the job it leads to pays somebody who starts in it. It has to read as the job's pay, never as our price.",
      message: "Starting pay: {amount} an hour",
      values,
    }),
    month: t({
      description:
        "[pay] Beside an exam's name: what the job it leads to pays somebody who starts in it. It has to read as the job's pay, never as our price.",
      message: "Starting pay: {amount} a month",
      values,
    }),
    week: t({
      description:
        "[pay] Beside an exam's name: what the job it leads to pays somebody who starts in it. It has to read as the job's pay, never as our price.",
      message: "Starting pay: {amount} a week",
      values,
    }),
    year: t({
      description:
        "[pay] Beside an exam's name: what the job it leads to pays somebody who starts in it. It has to read as the job's pay, never as our price.",
      message: "Starting pay: {amount} a year",
      values,
    }),
  };

  return words[pay.per];
}
