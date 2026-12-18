import {
  type Situation,
  type SituationEngine,
  type SituationFactValues,
} from "../steps/contract/simulation-content";

/** How close to a rounding boundary or a comparison two runs could disagree on another device. */
export const SITUATION_MARGIN = 1e-6;

export type SituationRule = { action: string; slot: string; trigger: string; value: number };

export type PendingRecord = { amount: number; count: number; record: string; remaining: number };

/** `starts` and `pending` come from the learner's world and replace the seed's `start`s. */
export type SituationRunContext = {
  facts?: SituationFactValues;
  pending?: readonly PendingRecord[];
  rule?: SituationRule | null;
  starts?: Readonly<Record<string, number>>;
};

type TurnTrace = { pending: PendingRecord[]; turn: number; values: Record<string, number> };

type SituationChange = { from: number; quantity: string; to: number; turn: number };

/** A note that the run went where certified content must never go: out of range, near a boundary. */
type SituationFlag = { kind: "bounds" | "margin" | "pending" | "rounding"; message: string };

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

export type SituationRunResult<TSituation extends SituationEngine = Situation> =
  | { beat: TSituation["beats"][number]; state: SituationSnapshot; status: "awaiting" }
  | {
      outcome: TSituation["outcomes"][number];
      outcomeTurn: number | null;
      state: SituationSnapshot;
      status: "ended";
    }
  | { error: string; status: "invalid" };

export class SituationRunError extends Error {
  override name = "SituationRunError";
}
