import { type Filter, jsonAt } from "@zoonk/db";
import { type PlanOperation } from "../plan-contract";

const FOLLOW_NOTICE = "followNotice";

export const PROPOSES_NOTICE_GRAPH = {
  RAW: (row) => jsonAt(row.payload, ["operations"]).contains([{ kind: FOLLOW_NOTICE }]),
} satisfies Filter<"planChanges">;

/** A notice's graph lands by itself when the notice is read: it is never a card to answer. */
export function proposesNoticeGraph(operations: readonly PlanOperation[]): boolean {
  return operations.some(({ kind }) => kind === FOLLOW_NOTICE);
}
