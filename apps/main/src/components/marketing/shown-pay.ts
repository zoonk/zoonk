import "server-only";
import { getMonthlyPlusPrices } from "@/data/subscriptions/get-plus-prices";
import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { getMonthlyPay } from "@zoonk/core/exams/page/monthly-pay";
import { formatMoney, toMajorUnits } from "@zoonk/utils/currency";

/** What a job pays beside what Plus costs, both a month's and in one currency. */
export type ShownPay = {
  /** The job's name as its notice gives it; null when the exam fills only one. */
  job: string | null;
  /** How many months of Plus one month's pay is. */
  months: number;
  noticeUrl: string | null;
  pay: string;
  price: string;
};

/** The exam's best paid job, as its page shows it; null when its notice gives no pay or we don't bill in its currency. */
export async function getShownPay({
  exam,
  locale,
}: {
  exam: Pick<ExamPage, "jobs" | "noticeUrl" | "pay">;
  locale: string;
}): Promise<ShownPay | null> {
  const jobs = exam.jobs.length > 1 ? exam.jobs : [{ ...exam, name: null }];

  const [best] = jobs
    .flatMap(({ name, noticeUrl, pay }) => {
      const monthly = pay && getMonthlyPay(pay);
      return monthly ? [{ currency: pay.currency, monthly, name, noticeUrl }] : [];
    })
    .toSorted((first, second) => second.monthly - first.monthly);

  if (!best) {
    return null;
  }

  const currency = best.currency.toLowerCase();
  const monthlyPrice = (await getMonthlyPlusPrices())[currency];

  if (monthlyPrice?.currency !== currency) {
    return null;
  }

  const price = toMajorUnits(monthlyPrice);

  return {
    job: best.name,
    months: Math.max(1, Math.round(best.monthly / price)),
    noticeUrl: best.noticeUrl ?? exam.noticeUrl,
    pay: formatMoney(best.monthly, currency, locale),
    price: formatMoney(price, currency, locale),
  };
}
