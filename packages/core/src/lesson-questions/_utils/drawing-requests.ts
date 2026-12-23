import { isJsonObject } from "@zoonk/utils/json";

/** A screen as the learner sees it: each picture's description, never how it was asked for. */
export function withoutDrawingRequests(content: unknown): unknown {
  if (Array.isArray(content)) {
    return content.map((entry) => withoutDrawingRequests(entry));
  }

  if (!isJsonObject(content)) {
    return content;
  }

  const isPicture = typeof content.alt === "string" && typeof content.prompt === "string";

  return Object.fromEntries(
    Object.entries(content).flatMap(([key, value]) =>
      isPicture && key === "prompt" ? [] : [[key, withoutDrawingRequests(value)]],
    ),
  );
}
