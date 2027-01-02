import { type PlanCase } from "./plan-cases";
import { type Turn } from "./plan-steps";

const PRESSES = new Set<PlanCase["change"]>(["buy a card", "cancel the card", "keep the card"]);

function silence(turn: Turn): void {
  const { world } = turn;
  turn.hasFailed = true;
  turn.isSilent = true;
  world.fake.fail(world.customer, Number.POSITIVE_INFINITY);
}

/** All day long. A press still gets its answer, and what else happened comes after midnight. */
export function holdNews(turn: Turn): void {
  const { it } = turn;

  if (it.stripe === "tells us after midnight, twice" && !turn.hasFailed) {
    silence(turn);
  }
}

export function answer(turn: Turn): void {
  turn.isSilent = false;
  turn.world.fake.fail(turn.world.customer, 0);
}

/** What Stripe misses is what was pressed, or else that a contract took a card's place. */
export function startSilence(turn: Turn, isPressed = false): void {
  const { it, model, world } = turn;
  const { change, stripe } = it;
  const next = model.getNext();
  const starts = model.contracts.some((one) => !one.isTakenBack && one.from === model.today);
  const isAsked = PRESSES.has(change) || !next;
  const isFailing = stripe === "fails once" || stripe === "fails all along";

  if (!isFailing || turn.hasFailed || !(isPressed ? isAsked : starts)) {
    return;
  }

  turn.hasFailed = true;
  turn.isSilent = stripe === "fails all along";
  world.fake.fail(world.customer, turn.isSilent ? Number.POSITIVE_INFINITY : 1);
}

/** A press gets its answer that day, and what else happens then is only heard after midnight. */
export async function answerPress(turn: Turn, press: () => Promise<void>): Promise<void> {
  const isHeld = turn.isSilent && PRESSES.has(turn.it.change);

  if (isHeld) {
    answer(turn);
  }

  startSilence(turn, true);
  await press();

  if (isHeld) {
    silence(turn);
  }
}
