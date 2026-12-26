import { type ModelCard, type ModelContract, countDaysLeft } from "../model-plans";
import { type Life } from "./life";
import { listGoing } from "./life-money";
import { type Made, type Step } from "./make-life";
import { DAYS_TO_WAIT, JOBS, LATE, LONG_WAITS, MINUTES, SHORT_WAITS, SLOW_WAITS } from "./picks";

const isFailing = ({ model: { plan } }: Life) =>
  plan.card?.failsNext === true && !plan.card.failedOn;

/** A card that fails does so once its month turns, and what's being made is there or dead within a day. */
function listWaits({ life, pace }: Made) {
  if (listGoing(life).length > 0) {
    return SHORT_WAITS;
  }

  if (pace === "months") {
    return SLOW_WAITS;
  }

  return isFailing(life) ? ([...DAYS_TO_WAIT, ...LONG_WAITS] as const) : DAYS_TO_WAIT;
}

const waitAny = (made: Made): Step => ({
  days: made.random.pick(listWaits(made)),
  jobs: made.random.pick(JOBS),
  minute: made.random.pick(MINUTES),
  what: "wait",
});

/** Until the evening before its month turns, and then past midnight. */
function waitForTurn({ life, random }: Made, payer: ModelCard | ModelContract): Step {
  const isGoing = listGoing(life).length > 0;
  const days = isGoing ? 1 : countDaysLeft(payer, life.model.today) - 1;

  return {
    days,
    jobs: random.pick(JOBS),
    minute: isGoing ? random.pick(MINUTES) : LATE,
    what: "wait",
  };
}

export function pickWait(made: Made): Step {
  const payer = made.life.model.plan.findPayer();
  return made.pace === "turns" && payer ? waitForTurn(made, payer) : waitAny(made);
}
