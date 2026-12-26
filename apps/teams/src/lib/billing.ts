import "server-only";
import { askTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { type BillPage, listBillPages } from "@zoonk/core/teams/money/change-plan";
import { seeAi, seeBill } from "@zoonk/core/teams/money/see-bill";
import { seeOffer } from "@zoonk/core/teams/money/see-offer";
import { seePeopleBill } from "@zoonk/core/teams/money/see-people-bill";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { io } from "next/cache";
import { readyOrMissing } from "./ready-or-missing";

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

async function readPeopleBill(company: string, firstDay: string) {
  "use cache: private";
  return askTeams(seePeopleBill, { company, input: { firstDay } });
}

/** `day` is the first one of a bill. */
export async function getPeopleBill(params: Promise<{ company: string; day: string }>) {
  const { company, day } = await params;
  return readyOrMissing(await readPeopleBill(company, day));
}

/** Anybody but an owner gets the answer of a page that isn't there. */
export async function getBill(params: Promise<{ company: string }>) {
  const { company } = await params;
  const answer = await readBill(company);
  return readyOrMissing(answer);
}

export async function getAi(params: Promise<{ company: string }>) {
  const { company } = await params;
  const answer = await readAi(company);
  return readyOrMissing(answer);
}

export async function getOffer(params: Promise<{ company: string }>) {
  const { company } = await params;
  const answer = await readOffer(company);
  return readyOrMissing(answer);
}

/** A page that needs Stripe draws what we know when it doesn't answer. */
export async function getBillPages(company: string): Promise<Map<string, BillPage[]>> {
  await io();
  const { data, error } = await safeAsync(() => listBillPages(company));

  if (error) {
    logWarning("A company's bills couldn't be read from Stripe:", error);
  }

  return data ?? new Map();
}

export type Bill = Awaited<ReturnType<typeof getBill>>;
export type BillMonth = Bill["bills"][number];
export type PeopleBill = Awaited<ReturnType<typeof getPeopleBill>>;
export type Ai = Awaited<ReturnType<typeof getAi>>;
export type Offer = Awaited<ReturnType<typeof getOffer>>;
