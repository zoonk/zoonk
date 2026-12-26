import { expect } from "vitest";
import { after } from "../model-calendar";
import { keyOf } from "../model-plans";
import { MICROS_PER_CENT } from "../plan-steps";
import { type Making } from "./lesson-world";
import { type Life } from "./life";

export type MakeStep =
  | { cents: number[]; kind: Making; name: string; what: "something is being made" }
  | { isMade: boolean; isTwice: boolean; name: string; what: "it's there or it fails" };

type Of<What extends MakeStep["what"]> = Extract<MakeStep, { what: What }>;

/** We say "about 60 cents" for a lesson, and one never costs more than twice that. */
const MOST_CENTS = 120;

/** Nothing is asked for while it's made, however many calls it takes. */
export async function beginMaking(
  { making, model: { minute, plan, today }, world }: Life,
  { cents, kind, name }: Of<"something is being made">,
): Promise<void> {
  const payer = plan.findPayer();

  const { holdId, status } = await world.beginMaking(
    kind,
    cents.map((some) => some * MICROS_PER_CENT),
  );

  expect({ status }).toStrictEqual({ status: payer ? "held" : "unpaid" });

  if (payer && holdId) {
    making.set(name, {
      began: { day: today, minute },
      cents: Math.min(
        cents.reduce((sum, some) => sum + some, 0),
        kind === "lesson" ? MOST_CENTS : Number.POSITIVE_INFINITY,
      ),
      holdId,
      plan: keyOf(payer),
    });
  }
}

/** A run that goes on for a day is dead, and nobody says how it ended. */
export function forgetDead({ making, model: { minute, today } }: Life): void {
  for (const [name, { began }] of making) {
    const isDead = today > after(began.day, 1) || (today > began.day && minute >= began.minute);

    if (isDead) {
      making.delete(name);
    }
  }
}

/** Once it's there it's paid, once, in the month it's ready in. What failed is ours, and so is what outlived its plan. */
export async function endMaking(
  { making, model: { plan }, world }: Life,
  { isMade, isTwice, name }: Of<"it's there or it fails">,
): Promise<void> {
  const made = making.get(name);

  if (!made) {
    return;
  }

  await world.endMaking(made.holdId, { isMade, isTwice });
  making.delete(name);

  if (isMade) {
    plan.spend(made.cents, plan.findStill(made.plan));
  }
}
