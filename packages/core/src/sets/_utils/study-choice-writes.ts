import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { oweMockPaper } from "../../exams/mocks/_utils/mock-supply-request";
import { type PlanSettings } from "../../plans/path/plan-state";
import { readPracticeAmount } from "../../plans/path/study-choices";
import { saveSetStops } from "./open-set";
import { planNextSet } from "./planned-set";
import { type SetFacts, loadSetFacts } from "./set-facts";
import { settleOpenSet } from "./settle-stop";

/**
 * What closes the open set under the learner's new practice choice, worked out as if the set were
 * planned again: a practice, the Trickster's short fight, or nothing. A phase's event never changes.
 */
function planClosingStop(facts: SetFacts) {
  const set = facts.openSet;

  if (!set) {
    return null;
  }

  const keys = new Set(set.stops.flatMap((stop) => (stop.kind === "lesson" ? [stop.key] : [])));

  const plan = planNextSet({
    items: facts.items.map((item) => (keys.has(item.key) ? { ...item, status: "todo" } : item)),
    longTask: null,
    phaseChallengesRequired: facts.phaseChallengesRequired,
    practice: facts.practice,
    prerequisites: facts.prerequisites,
    sets: facts.sets.filter((past) => past.finishedAt !== null),
  });

  const closing = plan.status === "set" ? plan.set.stops.at(-1) : undefined;
  return closing?.kind === "practice" || closing?.kind === "trickster" ? closing : null;
}

/**
 * The set the learner is in follows a change to their practice, as long as its closing stop hasn't
 * started: taking practice out drops it (a set left with nothing to do finishes), and bringing it
 * back, by a change or its undo, adds it again.
 */
export async function reconcileClosingStop(
  tx: TransactionClient,
  {
    after,
    before,
    goal,
    today,
  }: { after: PlanSettings; before: PlanSettings; goal: Goal; today: Date },
): Promise<void> {
  if (
    readPracticeAmount({ settings: after, today }) ===
    readPracticeAmount({ settings: before, today })
  ) {
    return;
  }

  const facts = await loadSetFacts({ client: tx, goal, now: new Date() });
  const set = facts?.openSet;

  if (!facts || !set || set.kind !== "lessons") {
    return;
  }

  const current = set.stops.find((stop) => stop.kind !== "lesson");

  if (current && (current.blockId || current.status !== "todo" || current.kind === "phaseEvent")) {
    return;
  }

  const wanted = planClosingStop(facts);

  if (current && !wanted) {
    await tx.goalSetStop.delete({ where: { id: current.id } });
    await settleOpenSet(tx, { goalId: goal.id, now: new Date() });
    return;
  }

  if (wanted && !current) {
    const offset = Math.max(-1, ...set.stops.map((stop) => stop.position)) + 1;
    await saveSetStops(tx, { offset, set, stops: [wanted] });
  }
}

/**
 * The paper of the first mock the learner just dated is written ahead, so it's ready on its day. A
 * goal asks for one paper at a time, so the next one's is asked for once this one's sitting starts.
 */
export async function oweDatedPapers(
  tx: TransactionClient,
  {
    after,
    before,
    goal,
  }: {
    after: PlanSettings;
    before: PlanSettings;
    goal: Parameters<typeof oweMockPaper>[0]["goal"];
  },
): Promise<void> {
  const first = after.mocks.turns.find(
    (turn) => !turn.blockId && !before.mocks.turns.some((old) => old.id === turn.id),
  );

  if (first) {
    await oweMockPaper({
      goal,
      paper: { area: null, day: first.day, kind: "full" },
      planned: true,
      tx,
    });
  }
}
