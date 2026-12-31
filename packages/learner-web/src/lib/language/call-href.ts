import { type CallSource } from "@zoonk/core/language/conversations/call-page-contract";

export type CallOrigin = "buddy" | "calls" | "exam" | "plan" | "speaking" | "unit";

export function callHref({ from, source }: { from: CallOrigin; source: CallSource }) {
  const query = new URLSearchParams({ from, kind: source.kind });

  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined) {
      query.set(key, value);
    }
  }

  return `/call?${query}`;
}
