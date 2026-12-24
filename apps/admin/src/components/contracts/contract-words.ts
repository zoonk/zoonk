import { formatCount } from "@/lib/format";
import { type ContractPlan, type PayWay } from "@zoonk/core/contracts/contract-terms";
import { daysBetweenIsoDays } from "@zoonk/utils/calendar-day";
import { formatPrice } from "@zoonk/utils/currency";

const DAYS_A_MONTH = 30.44;
const MONTHS_A_YEAR = 12;

export const PLAN_LABELS: Record<ContractPlan, string> = {
  company: "Page",
  school: "School",
  schoolAndLessons: "School and lessons",
  teams: "Teams",
};

export const PAY_WAY_LABELS: Record<PayWay, string> = {
  bankTransfer: "Bank transfer",
  boleto: "Boleto",
  check: "Check",
  other: "Another way",
  pix: "Pix",
  purchaseOrder: "Purchase order",
};

const EVERY_LABELS: Partial<Record<number, string>> = {
  1: "Every month",
  3: "Every 3 months",
  6: "Twice a year",
};

/** What the people a contract is for are called: students, or people at a company. */
export type PeopleWords = { many: string; one: string };

function labelOf(labels: Partial<Record<string, string>>, code: string): string {
  return labels[code] ?? code;
}

export function planLabel(plan: string | null): string {
  return plan ? labelOf(PLAN_LABELS, plan) : "";
}

/** `card` is a plan they pay for by themselves in the app. */
export function payHowLabel(payHow: string | null): string {
  if (!payHow) {
    return "";
  }

  return payHow === "card" ? "Card, in the app" : labelOf(PAY_WAY_LABELS, payHow);
}

export function payEveryLabel(months: number | null): string {
  return months === null ? "All at once" : (EVERY_LABELS[months] ?? `Every ${months} months`);
}

/** "a year", or how many months when it isn't one: what the price pays for is never a guess. */
export function periodWords({ endsOn, startsOn }: { endsOn: string; startsOn: string }): string {
  const days = daysBetweenIsoDays({ from: startsOn, to: endsOn }) + 1;
  const months = Math.max(1, Math.round(days / DAYS_A_MONTH));
  return months === MONTHS_A_YEAR ? "a year" : `for ${formatCount(months, "month")}`;
}

export function formatMoney(amount: number, currency: string): string {
  return formatPrice(amount, currency, "en");
}
