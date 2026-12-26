import { stripWrappingQuotes } from "@zoonk/utils/string";
import { z } from "zod";
import { cleanMindMapText } from "./mind-map-schema";

const MAX_SEARCH_TERMS = 6;

export const mindMapRequestSchema = z.object({
  listable: z.boolean(),
  scope: z.enum(["topic", "personal", "refused"]),
  scopeLine: z.string(),
  searchTerms: z.array(z.string()),
  title: z.string(),
});

export type MindMapRequestReading = z.infer<typeof mindMapRequestSchema>;

/**
 * What code can repair, it repairs: a topic without a title can't be shared, so it stays private,
 * and only a shared topic keeps search terms or a public page.
 */
export function normalizeMindMapRequest(raw: MindMapRequestReading): MindMapRequestReading {
  const title = stripWrappingQuotes(cleanMindMapText(raw.title));

  if (raw.scope === "refused") {
    return { listable: false, scope: "refused", scopeLine: "", searchTerms: [], title: "" };
  }

  const scope = raw.scope === "topic" && title ? "topic" : "personal";
  const topic = scope === "topic";

  return {
    listable: topic && raw.listable,
    scope,
    scopeLine: cleanMindMapText(raw.scopeLine),
    searchTerms: topic
      ? [...new Set(raw.searchTerms.map((term) => cleanMindMapText(term)).filter(Boolean))].slice(
          0,
          MAX_SEARCH_TERMS,
        )
      : [],
    title,
  };
}
