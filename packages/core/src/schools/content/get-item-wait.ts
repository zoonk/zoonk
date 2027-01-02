import "server-only";
import { type ContentPiece } from "@zoonk/db/enums";
import { listFullLimits } from "../../library/official-units/claim-writing";
import { readSchoolFacts } from "../access/school-facts";
import { type ItemWait } from "../library/library-contract";
import { pickStage } from "../work/old-enough";
import { findPayment, listPieces } from "./content-payment";
import { readContentState } from "./content-state";

/**
 * Whether nothing new is written for this school until it picks a plan: its trial had all it may, or its plan is
 * over. One that pays is never told of a stop, since our team was.
 */
export async function waitsForPlan({
  pieces,
  schoolId,
}: {
  pieces: readonly ContentPiece[];
  schoolId: string;
}): Promise<boolean> {
  const now = new Date();
  const school = await readSchoolFacts(schoolId);
  const piece = pieces.find((one) => one === "ownLesson");
  const payment = school && (await findPayment({ now, piece, school }));

  if (!payment) {
    return true;
  }

  return payment.payer === "trial" && (await listFullLimits({ payment, pieces })).length > 0;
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

  const [state, needsPlan] = await Promise.all([
    readContentState({ itemIds: [itemId], language, stage }),
    waitsForPlan({ pieces: listPieces({ isWriting }), schoolId }),
  ]);

  const { classPlan = "none" } = state.get(itemId) ?? {};

  if (classPlan === "stopped" || classPlan === "writing") {
    return { kind: classPlan };
  }

  if (needsPlan) {
    return { kind: "needsPlan" };
  }

  // Its turn comes within minutes, which is the same to whoever waits.
  return isAsked ? { kind: "writing" } : { kind: "notWritten" };
}
