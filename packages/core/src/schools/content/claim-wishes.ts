import "server-only";
import {
  type ContentPayment,
  type WantedItem,
  type WritingKey,
  claimWriting,
} from "../../library/official-units/claim-writing";
import { countRunning } from "../../library/official-units/writing-rows";
import { reportStopped, tellContentUse } from "./tell-content-use";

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
  running,
  wishes,
}: {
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
    const claim = await claimWriting({ canWait, items, payment });

    if (claim.status === "claimed") {
      runs.push(...claim.runs);
    } else if (claim.status === "full") {
      if (payment.organizationId) {
        full.add(payment.organizationId);
      }

      // oxlint-disable-next-line no-await-in-loop -- Only the first of a day does anything.
      await reportStopped(payment);
    }
  }

  return { full, runs };
}

/** What can wait has turns of its own, since it holds one for hours. */
export async function claimWishes({ wishes }: { wishes: readonly Wish[] }): Promise<Claimed> {
  const running = {
    later: await countRunning({ canWait: true }),
    soon: await countRunning({ canWait: false }),
  };

  const soon = await claimInOrder({
    running: running.soon,
    wishes: wishes.filter(({ canWait }) => !canWait),
  });

  const later = await claimInOrder({
    running: running.later,
    wishes: wishes.filter(({ canWait }) => canWait),
  });

  const payers = new Set(wishes.flatMap(({ payment }) => payment.organizationId ?? []));

  for (const schoolId of payers) {
    // oxlint-disable-next-line no-await-in-loop -- A few schools a minute, on a connection everybody shares.
    await tellContentUse(schoolId);
  }

  return { full: new Set([...soon.full, ...later.full]), runs: [...soon.runs, ...later.runs] };
}
