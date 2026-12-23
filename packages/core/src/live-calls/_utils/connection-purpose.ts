import { type LiveCallPurpose } from "@zoonk/ai/tasks/live-calls/live-call-purpose";

/** What a saved connection's call is for. The row doesn't say yet, since every call is a language one. */
export function getConnectionPurpose(): LiveCallPurpose {
  return "language";
}
