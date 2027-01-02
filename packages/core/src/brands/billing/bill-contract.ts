/** A company's plan as its owners read it. Amounts are whole US cents. */
export type CompanyPlanStatus =
  | { status: "none" }
  | { status: "active" }
  /** Runs until `endsAt`, then learners use their own plans. */
  | { endsAt: string; status: "canceling" }
  /** The last charge failed. From `sponsorEndsAt` new lessons use each learner's own plan. */
  | { sponsorEndsAt: string; status: "pastDue" }
  | { endedAt: string | null; status: "canceled" };

export type CompanyMonth = {
  aiCents: number;
  endsAt: string;
  finishedLessons: number;
  lessonCents: number;
  /** The whole bill it may reach, the subscription included; null without a limit. */
  limitCents: number | null;
  /** The limit has no room for another new lesson, so nothing new goes on the bill. */
  limitReached: boolean;
  newLessons: number;
  startsAt: string;
  subscriptionCents: number;
  totalCents: number;
  /** What the company started that waits for a higher limit or the next month. Zero while there's room. */
  waiting: { changes: number; lessons: number };
};

export type CompanyInvoice = {
  amountCents: number;
  createdAt: string;
  currency: string;
  id: string;
  /** Our months it bills. A first invoice has none of our lines. */
  periodIds: string[];
  status: "due" | "paid" | "void";
  url: string | null;
};
