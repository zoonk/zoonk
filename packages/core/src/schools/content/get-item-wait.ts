import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { listFullLimits } from "../../library/official-units/claim-writing";
import { readSchoolFacts } from "../access/school-facts";
import { type ItemWait } from "../library/library-contract";
import { canWriteIn, pickStage } from "../work/old-enough";
import { findPayment, listPieces } from "./content-payment";
import { readContentState } from "./content-state";

/** Why an item has no class to give yet. Whoever asks was already let into this school's teaching. */
/** `opensAt` is when it has room again. Null when its plan has nothing left. */
type Room = { isFull: false } | { isFull: true; opensAt: Date | null };

async function readRoom({
  isWriting,
  now,
  schoolId,
}: {
  isWriting: boolean;
  now: Date;
  schoolId: string;
}): Promise<Room> {
  const school = await readSchoolFacts(schoolId);
  const payment = school && (await findPayment({ now, school }));

  if (!payment) {
    return { isFull: true, opensAt: null };
  }

  const full = await listFullLimits({ payment, pieces: listPieces(school, { isWriting }) });
  const { endsAt } = school.plan;

  // A plan that's over by then has nothing to wait for.
  const opens = full.map(({ opensAt }) =>
    opensAt && endsAt && endsAt <= opensAt ? null : opensAt,
  );

  return full.length === 0
    ? { isFull: false }
    : { isFull: true, opensAt: opens.includes(null) ? null : (opens[0] ?? null) };
}

/** What of this item isn't there yet, while something else of it can be used. */
export async function listPiecesToCome({
  age,
  itemId,
  language,
}: {
  age: number | null;
  itemId: string;
  language: string;
}): Promise<("lessons" | "writingTask")[]> {
  const stage = age === null ? null : pickStage(age);

  if (stage === undefined) {
    return [];
  }

  const state = await readContentState({ itemIds: [itemId], language, stage });
  const { lessons, writingTask } = state.get(itemId) ?? {};

  return [
    // One that failed waits for our team, and the others stay.
    ...(lessons === "writing" || lessons === "stopped" ? (["lessons"] as const) : []),
    ...(writingTask === "writing" ? (["writingTask"] as const) : []),
  ];
}

export async function getItemWait({
  age,
  isAsked,
  isShared,
  isWriting,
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
  isWriting: boolean;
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
    readRoom({ isWriting, now, schoolId }),
  ]);

  const { classPlan = "none" } = state.get(itemId) ?? {};

  if (classPlan === "stopped" || classPlan === "writing") {
    return { kind: classPlan };
  }

  if (!canWriteIn({ language, stage })) {
    return { kind: "tooYoung" };
  }

  if (room.isFull) {
    return room.opensAt
      ? { kind: "notWritten", opensOn: toIsoDay(room.opensAt) }
      : { kind: "noneLeft" };
  }

  // Its turn comes within minutes, which is the same to whoever waits.
  return isAsked ? { kind: "writing" } : { kind: "notWritten", opensOn: null };
}
