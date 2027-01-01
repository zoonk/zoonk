import { type CallSource } from "@zoonk/core/language/conversations/call-page-contract";

const CALL_ORIGINS = ["buddy", "calls", "exam", "plan", "speaking", "unit"] as const;

export type CallOrigin = (typeof CALL_ORIGINS)[number];

export function readCallOrigin(from: unknown): CallOrigin | undefined {
  return CALL_ORIGINS.find((origin) => origin === from);
}

export function callHref({ from, source }: { from: CallOrigin; source: CallSource }) {
  const query = new URLSearchParams({ from, kind: source.kind });

  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined) {
      query.set(key, value);
    }
  }

  return `/call?${query}`;
}
