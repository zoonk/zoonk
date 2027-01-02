import { type ExamPay } from "../../library/exams/exam-pay-contract";

const MONTHS_PER_YEAR = 12;

/** What a job pays a month; null for a pay no month can be told from, such as an hour's. */
export function getMonthlyPay({ amount, per }: ExamPay): number | null {
  const months = { hour: null, month: 1, week: null, year: MONTHS_PER_YEAR }[per];
  return months && amount / months;
}
