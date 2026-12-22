import { type LiveCallConnection } from "@zoonk/db";
import { type UsageDecision } from "../../entitlements/contract";

export type LiveCallRefusal =
  | Exclude<UsageDecision, { status: "allowed" }>
  | {
      status:
        | "callsPaused"
        | "conversationEnded"
        | "plusRequired"
        | "notFound"
        | "previousConnectionClosing"
        | "retryable";
    }
  /** `error` carries the failure it holds, for the route to report. */
  | { error: Error; status: "retryable" }
  | { connectionId: string; conversationId: string; status: "callInProgress" }
  | { period: "day"; status: "connectionLimitReached" };

export type LiveCallReservationResult =
  | LiveCallRefusal
  | { connection: LiveCallConnection; status: "reserved" };

export type LiveCallDeadlineScheduler = (input: {
  connectionId: string;
  deadlineAt: Date;
}) => Promise<unknown>;
