import { type PlanOperation } from "../plan-contract";

const FOLLOW_NOTICE = "followNotice";
const operationsPath = ["operations"];

export const noticeGraphPayload = {
  array_contains: [{ kind: FOLLOW_NOTICE }],
  path: operationsPath,
};

/** A notice's graph lands by itself when the notice is read: it is never a card to answer. */
export function proposesNoticeGraph(operations: readonly PlanOperation[]): boolean {
  return operations.some(({ kind }) => kind === FOLLOW_NOTICE);
}
