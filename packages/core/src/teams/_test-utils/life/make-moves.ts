import { expect } from "vitest";
import { after } from "../model-calendar";
import { keyOf } from "../model-plans";
import { MICROS_PER_CENT } from "../plan-steps";
import { type Life } from "./life";

export type MakeStep =
  | { cents: number[]; name: string; what: "a lesson is being written" }
  | { isMade: boolean; isTwice: boolean; name: string; what: "that lesson ends" };

type Of<What extends MakeStep["what"]> = Extract<MakeStep, { what: What }>;

/** We say "about 60 cents", and one never costs more than twice that. */
const MOST_CENTS = 120;

/** Nothing is asked for while it's written, however many calls it takes. */
export async function beginLesson(
  { making, model: { minute, plan, today }, world }: Life,
  { cents, name }: Of<"a lesson is being written">,
): Promise<void> {
  const payer = plan.findPayer();
  const { holdId, status } = await world.beginLesson(cents.map((some) => some * MICROS_PER_CENT));

  expect({ status }).toStrictEqual({ status: payer ? "held" : "unpaid" });

  if (payer && holdId) {
    making.set(name, {
      began: { day: today, minute },
      cents: cents.reduce((sum, some) => sum + some, 0),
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
export async function endLesson(
  { making, model: { plan }, world }: Life,
  { isMade, isTwice, name }: Of<"that lesson ends">,
): Promise<void> {
  const lesson = making.get(name);

  if (!lesson) {
    return;
  }

  await world.endLesson(lesson.holdId, { isMade, isTwice });
  making.delete(name);

  if (isMade) {
    plan.spend(Math.min(lesson.cents, MOST_CENTS), plan.findStill(lesson.plan));
  }
}
