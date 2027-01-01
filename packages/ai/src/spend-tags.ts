import { getSpentOn } from "./provenance/billed-calls";

const TAGS = "ai-reporting-tags";

/** AI Gateway's own reports group by these, so what one thing costs us is a question `pnpm ai:spend` answers. */
export function addSpendTag(headers: Headers): Headers {
  const spentOn = getSpentOn();

  if (spentOn) {
    headers.set(TAGS, [headers.get(TAGS), spentOn].filter(Boolean).join(","));
  }

  return headers;
}

export function withSpendTag(send: typeof fetch = globalThis.fetch): typeof fetch {
  return (input, init) =>
    send(input, { ...init, headers: addSpendTag(new Headers(init?.headers)) });
}
