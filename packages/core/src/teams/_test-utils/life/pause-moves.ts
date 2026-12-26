import { getNextMonth, pauseCard as pauseModel } from "../model-plans";
import { type Life } from "./life";
import { type Of, hear, startMonths } from "./plan-moves";

/** Our job reads every pause there was. */
export function hearPauses({ model: { plan }, ...life }: Life): void {
  const { unheardPause } = life;

  if (unheardPause) {
    const { card, to } = unheardPause;
    pauseModel(card, { ...unheardPause, isReplaced: card !== plan.card });

    if (to) {
      plan.resume(to);
    }
  }
}

/** Not one that's on its way out already, for another reason. */
export function mayPause({ model: { plan }, unheardPause }: Life): boolean {
  const { card } = plan;

  return Boolean(
    card?.isHeard &&
    card.knownFrom &&
    !card.isEnded &&
    !card.pausedOn &&
    !unheardPause &&
    !card.failedOn &&
    !card.isCanceled &&
    // Paused on the day it was bought twice, which of the two that day was says nobody's money.
    card.method === `pm_${plan.bought}`,
  );
}

/** One nobody tells us of is found by our next job, at Stripe's own moment, and until then everybody gets in. */
export async function pauseCard(
  life: Life,
  { isHeard }: Of<"pause the card in Stripe">,
): Promise<void> {
  const { model, world } = life;
  const { plan } = model;
  const { card, today } = plan;

  if (!card || !mayPause(life)) {
    return;
  }

  const pause = { from: today, through: plan.getStripeDay() };

  if (isHeard) {
    await world.pauseCard();
    plan.hear();
    pauseModel(card, { ...pause, isReplaced: false });
  } else {
    world.pauseUnheard();
    life.unheardPause = { ...pause, card, to: null };
  }
}

export async function resumeCard(
  life: Life,
  { isHeard, isRestart }: Of<"resume the card in Stripe">,
): Promise<void> {
  const { model, unheardPause, world } = life;
  const { plan } = model;
  const { card } = plan;
  const isPaused = card?.pausedOn ?? unheardPause?.from;

  // Past its month, only a new billing date makes sense.
  if (!card || !isPaused || (getNextMonth(card) <= plan.today && !isRestart)) {
    return;
  }

  const anchor = isRestart ? "now" : "unchanged";

  if (!isHeard && unheardPause && !isRestart) {
    world.resumeUnheard(anchor);
    unheardPause.to ??= plan.today;
    return;
  }

  // Our job had to know of the pause first.
  if (unheardPause) {
    return;
  }

  await world.resumeCard(anchor);

  if (isRestart) {
    plan.restart();
    startMonths(life, 0);
  } else {
    plan.resume();
  }

  hear(life);
}
