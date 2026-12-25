import { toIsoDay } from "@zoonk/utils/calendar-day";
import { expect } from "vitest";
import { hasLivePlan } from "../has-live-plan";
import { getTeamsCustomer } from "../staff/get-teams-customer";
import { listTeamsCustomers } from "../staff/list-teams-customers";
import {
  type Row,
  describePlan,
  listBills,
  listExpected,
  listLastDays,
  listReceived,
} from "./model-money";
import { type PlanModel } from "./plan-model";
import { type PlanWorld } from "./plan-world";

const MANY = 10_000;

const keyOf = (row: { contract: string; dueOn: string; kind?: string }) =>
  `${row.contract} ${row.dueOn} ${row.kind ?? ""}`;

const sorted = <Named extends { contract: string; dueOn: string; kind?: string }>(
  rows: readonly Named[],
) => rows.toSorted((a, b) => keyOf(a).localeCompare(keyOf(b)));

/** What our team sees of each contract, and what it can press or pick. */
async function readAdmin(world: PlanWorld, running: string | undefined) {
  const customer = await getTeamsCustomer(world.organizationId);

  if (customer.status !== "ready") {
    throw new Error(customer.status);
  }

  const { card, contracts, firstStart } = customer;
  const days = contracts.find(({ id }) => world.nameOf(id) === running)?.lastDays ?? null;

  return {
    firstStart,
    hasCard: card !== null,
    lastDays: days && { from: toIsoDay(days.from), to: days.to && toIsoDay(days.to) },
    rows: sorted(
      contracts.flatMap(({ id, payments }): Row[] =>
        payments.map(({ amount, dueOn, kind, mayBePaid, paidOn }) => ({
          cents: amount,
          contract: world.nameOf(id),
          dueOn: toIsoDay(dueOn),
          kind,
          mayBePaid,
          paidOn: paidOn && toIsoDay(paidOn),
        })),
      ),
    ),
    soFar: sorted(
      contracts.flatMap(({ id, soFar }) =>
        soFar.map(({ cents, dueOn, readyOn }) => ({
          cents,
          contract: world.nameOf(id),
          dueOn: toIsoDay(dueOn),
          readyOn: toIsoDay(readyOn),
        })),
      ),
    ),
  };
}

type Page = Awaited<ReturnType<PlanWorld["readBill"]>>;

function readPlan({ plan }: Page) {
  const next = plan.next && {
    price: plan.next.priceCents,
    startsOn: toIsoDay(plan.next.startsOn),
    unit: plan.next.unit,
  };

  if (plan.kind !== "contract") {
    return { isPaused: plan.kind === "card" && plan.isPaused, kind: plan.kind, next };
  }

  const { endsOn, priceCents, unit } = plan;

  return {
    isPaused: false,
    kind: "contract",
    next,
    price: priceCents,
    unit,
    until: endsOn && toIsoDay(endsOn),
  };
}

const listRows = (bills: readonly { cents: number; from: string; to: string }[]) =>
  bills.map(({ cents, from, to }) => `${from} – ${to}: ${cents}`).toSorted();

const listComing = (
  received: readonly { cents: number; paidOn: string | null; startsOn: string | null }[],
) =>
  received.map(({ cents, paidOn, startsOn }) => `${paidOn}: ${cents} for ${startsOn}`).toSorted();

/** Which of our lists it's in, whatever its older plans say. */
async function readStage(organizationId: string): Promise<string | undefined> {
  const list = await listTeamsCustomers({ limit: MANY, offset: 0, view: "all" });

  return list.status === "ready"
    ? list.customers.find(({ id }) => id === organizationId)?.stage
    : undefined;
}

function findStage(model: PlanModel): string {
  const running = model.getRunning();

  if (running || model.getPlan() === "card") {
    return running?.price === null ? "trial" : "active";
  }

  if (model.getNext()) {
    return "upcoming";
  }

  const hadCard = model.cards.some(({ knownFrom }) => knownFrom !== null);
  return hadCard || model.listStanding().length > 0 ? "ended" : "none";
}

/** Everything somebody could read or press at this moment, against what the model works out by itself. */
export async function checkNow({
  isWhole = false,
  model,
  world,
}: {
  /** With our team's list, which reads every company there is. */
  isWhole?: boolean;
  model: PlanModel;
  world: PlanWorld;
}): Promise<void> {
  const { organizationId } = world;
  const { rows, soFar } = listExpected(model);
  const running = model.getRunning();

  const [page, ai, admin, isOpen, stage] = await Promise.all([
    world.readBill(),
    world.readAi(),
    readAdmin(world, running?.name),
    hasLivePlan(organizationId),
    isWhole ? readStage(organizationId) : null,
  ]);

  const shown = [...page.bills, ...(page.month ? [page.month] : [])];

  expect({
    admin,
    ai: { cents: ai.aiCents, isFull: ai.isLimitFull },
    bills: listRows(
      shown.map(({ firstDay, lastDay, totalCents }) => ({
        cents: totalCents,
        from: toIsoDay(firstDay),
        to: toIsoDay(lastDay),
      })),
    ),
    isOpen,
    plan: readPlan(page),
    received: listComing(
      page.received.map(({ cents, paidOn, startsOn }) => ({
        cents,
        paidOn: toIsoDay(paidOn),
        startsOn: startsOn && toIsoDay(startsOn),
      })),
    ),
    stage,
  }).toStrictEqual({
    admin: {
      firstStart: model.getFirstStart(),
      hasCard: Boolean(model.card?.knownFrom),
      lastDays: running && listLastDays(model, running),
      rows: sorted(rows),
      soFar: sorted(soFar),
    },
    ai: {
      cents: model.getAiUsed(),
      isFull: ai.limitCents !== null && model.getAiUsed() >= ai.limitCents,
    },
    bills: listRows(listBills(model)),
    isOpen: model.isOpen(),
    plan: { isPaused: !running && model.isPaused(), ...describePlan(model) },
    received: listComing(listReceived(model)),
    stage: isWhole ? findStage(model) : null,
  });
}
