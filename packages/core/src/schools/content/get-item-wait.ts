import "server-only";
import { type ContentPayer } from "@zoonk/db";
import { isPastLimit } from "../../library/official-units/claim-writing";
import { readSchoolFacts } from "../access/school-facts";
import { pickStage } from "../work/old-enough";
import { getNextPotMonth } from "./content-limits";
import { findPayment, listPieces } from "./content-payment";
import { readContentState } from "./content-state";

/** Why an item has no class to give yet. Whoever asks was already let into this school's teaching. */
export type ItemWait =
  /** Nobody asked for it. `opensOn` is the day it could be written, when the money for this month is gone. */
  | { kind: "notWritten"; opensOn: string | null }
  /** The school's plan has nothing left for new ones. */
  | { kind: "noneLeft" }
  /** From the school's own curriculum, which nobody else reads. */
  | { kind: "own" }
  /** It didn't pass its readers, so our team looks at it. */
  | { kind: "stopped" }
  | { kind: "tooYoung" }
  | { kind: "writing" };

type Room = { isFull: boolean; payer: ContentPayer | null };

async function readRoom({ now, schoolId }: { now: Date; schoolId: string }): Promise<Room> {
  const school = await readSchoolFacts(schoolId);
  const payment = school && (await findPayment(school));

  return school && payment
    ? {
        isFull: await isPastLimit({ now, payment, pieces: listPieces(school) }),
        payer: payment.payer,
      }
    : { isFull: true, payer: null };
}

export async function getItemWait({
  age,
  isAsked,
  isShared,
  itemId,
  language,
  schoolId,
}: {
  /** The class's. Null for someone looking around. */
  age: number | null;
  /** Somebody planned a class on it here. */
  isAsked: boolean;
  /** False for an item of the school's own curriculum. */
  isShared: boolean;
  itemId: string;
  language: string;
  schoolId: string;
}): Promise<ItemWait> {
  if (!isShared) {
    return { kind: "own" };
  }

  const stage = age === null ? null : pickStage(age);

  if (stage === undefined) {
    return { kind: "tooYoung" };
  }

  const now = new Date();

  const [state, { isFull, payer }] = await Promise.all([
    readContentState({ itemIds: [itemId], language, stage }),
    readRoom({ now, schoolId }),
  ]);

  const { classPlan = "none" } = state.get(itemId) ?? {};

  if (classPlan === "stopped" || classPlan === "writing") {
    return { kind: classPlan };
  }

  if (isFull && payer !== "alone") {
    return { kind: "noneLeft" };
  }

  if (isFull) {
    return { kind: "notWritten", opensOn: getNextPotMonth(now).toISOString().slice(0, 10) };
  }

  // Its turn comes within minutes, which is the same to whoever waits.
  return isAsked ? { kind: "writing" } : { kind: "notWritten", opensOn: null };
}
