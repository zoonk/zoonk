import "server-only";
import {
  type ContentPayment,
  type WantedItem,
  type WritingKey,
  claimWriting,
} from "../../library/official-units/claim-writing";
import { countRunning } from "../../library/official-units/writing-rows";

/** What a class needs written, when it needs it, and who pays. */
export type Wish = {
  canWait: boolean;
  items: WantedItem[];
  neededOn: string;
  payment: ContentPayment;
};

/** Each is a few minutes of many calls, and nobody waits for more than the first few. */
const MOST_AT_ONCE = 12;

type Claimed = { full: Set<string>; runs: WritingKey[] };

/** Whoever needs it first goes first, up to what may run at once and what each payer has left. */
async function claimInOrder({
  now,
  running,
  wishes,
}: {
  now: Date;
  running: number;
  wishes: readonly Wish[];
}): Promise<Claimed> {
  const full = new Set<string>();
  const runs: WritingKey[] = [];

  for (const { canWait, items, payment } of wishes.toSorted((a, b) =>
    a.neededOn.localeCompare(b.neededOn),
  )) {
    if (running + runs.length >= MOST_AT_ONCE) {
      break;
    }

    // oxlint-disable-next-line no-await-in-loop -- Each claim counts what the one before set aside.
    const claim = await claimWriting({ canWait, items, now, payment });

    if (claim.status === "claimed") {
      runs.push(...claim.runs);
    } else if (claim.status === "full") {
      full.add(payment.organizationId);
    }
  }

  return { full, runs };
}

/** What can wait has turns of its own, since it holds one for hours. */
export async function claimWishes({
  now,
  wishes,
}: {
  now: Date;
  wishes: readonly Wish[];
}): Promise<Claimed> {
  const running = {
    later: await countRunning({ canWait: true }),
    soon: await countRunning({ canWait: false }),
  };

  const soon = await claimInOrder({
    now,
    running: running.soon,
    wishes: wishes.filter(({ canWait }) => !canWait),
  });

  const later = await claimInOrder({
    now,
    running: running.later,
    wishes: wishes.filter(({ canWait }) => canWait),
  });

  return { full: new Set([...soon.full, ...later.full]), runs: [...soon.runs, ...later.runs] };
}
