import "server-only";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { listBillPages } from "@zoonk/core/teams/money/change-plan";
import { seeAi, seeBill } from "@zoonk/core/teams/money/see-bill";
import { seeOffer } from "@zoonk/core/teams/money/see-offer";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { io } from "next/cache";
import { notFound } from "next/navigation";

async function readBill(company: string) {
  "use cache: private";
  return askTeams(seeBill, { company, input: {} });
}

async function readAi(company: string) {
  "use cache: private";
  return askTeams(seeAi, { company, input: {} });
}

async function readOffer(company: string) {
  "use cache: private";
  return askTeams(seeOffer, { company, input: {} });
}

/** What the company pays. Anybody but an owner gets the answer of a page that isn't there. */
export async function getBill(params: Promise<{ company: string }>) {
  const { company } = await params;
  const answer = await readBill(company);
  return answer.status === "ready" ? answer.data : notFound();
}

export async function getAi(params: Promise<{ company: string }>) {
  const { company } = await params;
  const answer = await readAi(company);
  return answer.status === "ready" ? answer.data : notFound();
}

export async function getOffer(params: Promise<{ company: string }>) {
  const { company } = await params;
  const answer = await readOffer(company);
  return answer.status === "ready" ? answer.data : notFound();
}

/** Where each bill opens. A page that needs Stripe draws what we know when it doesn't answer. */
export async function getBillPages(company: string): Promise<Map<string, string>> {
  await io();
  const { data, error } = await safeAsync(() => listBillPages(company));

  if (error) {
    logWarning("A company's bills couldn't be read from Stripe:", error);
  }

  return data ?? new Map();
}

export type Bill = Awaited<ReturnType<typeof getBill>>;
export type BillMonth = Bill["bills"][number];
export type Ai = Awaited<ReturnType<typeof getAi>>;
export type Offer = Awaited<ReturnType<typeof getOffer>>;
