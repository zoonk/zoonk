import { type LiveCallConnection } from "@zoonk/db";
import { type UsageDecision } from "../entitlements/contract";
import { type LiveCallOwner } from "./live-call-owner";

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
  | { connectionId: string; owner: Pick<LiveCallOwner, "id" | "purpose">; status: "callInProgress" }
  | { period: "day"; status: "connectionLimitReached" };

export type LiveCallReservationResult =
  | LiveCallRefusal
  | { connection: LiveCallConnection; status: "reserved" };

export type LiveCallDeadlineScheduler = (input: {
  connectionId: string;
  deadlineAt: Date;
}) => Promise<unknown>;
