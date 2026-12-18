import {
  type SituationBeat,
  type SituationFactValues,
  type SituationOutcome,
} from "../steps/contract/simulation-content";

/** How close to a rounding boundary or a comparison two runs could disagree on another device. */
export const SITUATION_MARGIN = 1e-6;

export type SituationRule = { action: string; slot: string; trigger: string; value: number };

export type SituationRunContext = {
  facts?: SituationFactValues;
  rule?: SituationRule | null;
  /** Carried values from the learner's world, read instead of each quantity's `start`. */
  starts?: Readonly<Record<string, number>>;
};

export type PendingRecord = { amount: number; count: number; record: string; remaining: number };

export type TurnTrace = { pending: PendingRecord[]; turn: number; values: Record<string, number> };

export type SituationChange = { from: number; quantity: string; to: number; turn: number };

/** A note that the run went where certified content must never go: out of range, near a boundary. */
export type SituationFlag = { kind: "bounds" | "margin" | "pending" | "rounding"; message: string };

export type RunState = {
  changes: SituationChange[];
  flags: SituationFlag[];
  operations: number;
  pending: PendingRecord[];
  revealed: Set<string>;
  trace: TurnTrace[];
  turn: number;
  values: Record<string, number>;
};

export type SituationSnapshot = {
  changes: SituationChange[];
  flags: SituationFlag[];
  pending: PendingRecord[];
  revealed: string[];
  trace: TurnTrace[];
  values: Record<string, number>;
};

export type SituationRunResult =
  | { beat: SituationBeat; state: SituationSnapshot; status: "awaiting" }
  | {
      outcome: SituationOutcome;
      outcomeTurn: number | null;
      state: SituationSnapshot;
      status: "ended";
    }
  | { error: string; status: "invalid" };

/** A run the situation can't play: a move or value it doesn't have, a formula that fails. */
export class SituationRunError extends Error {
  override name = "SituationRunError";
}
