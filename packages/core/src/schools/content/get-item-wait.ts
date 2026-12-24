import "server-only";
import { listFullLimits } from "../../library/official-units/claim-writing";
import { readSchoolFacts } from "../access/school-facts";
import { pickStage } from "../work/old-enough";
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

/** `opensAt` is when it has room again. Null when its plan has nothing left. */
type Room = { isFull: false } | { isFull: true; opensAt: Date | null };

async function readRoom({ now, schoolId }: { now: Date; schoolId: string }): Promise<Room> {
  const school = await readSchoolFacts(schoolId);
  const payment = school && (await findPayment({ now, school }));

  if (!payment) {
    return { isFull: true, opensAt: null };
  }

  const full = await listFullLimits({ payment, pieces: listPieces(school) });
  const { endsAt } = school.plan;

  // A plan that's over by then has nothing to wait for.
  const opens = full.map(({ opensAt }) =>
    opensAt && endsAt && endsAt <= opensAt ? null : opensAt,
  );

  return full.length === 0
    ? { isFull: false }
    : { isFull: true, opensAt: opens.includes(null) ? null : (opens[0] ?? null) };
}

/** Whether lessons of this item aren't there yet, while another one can be used. */
export async function hasLessonsToCome({
  age,
  itemId,
  language,
}: {
  age: number | null;
  itemId: string;
  language: string;
}): Promise<boolean> {
  const stage = age === null ? null : pickStage(age);

  if (stage === undefined) {
    return false;
  }

  const state = await readContentState({ itemIds: [itemId], language, stage });
  const lessons = state.get(itemId)?.lessons;
  return lessons === "writing" || lessons === "stopped";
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

  const [state, room] = await Promise.all([
    readContentState({ itemIds: [itemId], language, stage }),
    readRoom({ now, schoolId }),
  ]);

  const { classPlan = "none" } = state.get(itemId) ?? {};

  if (classPlan === "stopped" || classPlan === "writing") {
    return { kind: classPlan };
  }

  if (room.isFull) {
    return room.opensAt
      ? { kind: "notWritten", opensOn: room.opensAt.toISOString().slice(0, 10) }
      : { kind: "noneLeft" };
  }

  // Its turn comes within minutes, which is the same to whoever waits.
  return isAsked ? { kind: "writing" } : { kind: "notWritten", opensOn: null };
}
