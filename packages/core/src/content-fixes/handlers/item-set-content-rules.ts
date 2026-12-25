import { isDeepStrictEqual } from "node:util";
import { type Item, type ItemSet } from "@zoonk/db";
import { z } from "zod";
import { parseItemSetContent } from "../../library/items/item-set-content";
import { type Json, type Refusal, refuse, toJson } from "../_utils/resolved-change";
import { checkItemContent } from "./item-content-rules";

const QUESTIONS_DIFFER = "Send every question once, in its existing order.";

export function checkReplacement(
  set: ItemSet & { items: Item[] },
  sent: { content: Json; questions: { id: string; content: Json }[] },
): { content: Json; questions: { id: string; content: Json }[] } | Refusal {
  let content: Json;

  try {
    content = toJson(parseItemSetContent({ content: sent.content, kind: set.kind }).content);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return refuse(error.message);
    }

    throw error;
  }

  if (set.kind === "audio" && !isDeepStrictEqual(set.content, content)) {
    return refuse("An audio set keeps its recording and transcript; a fix cannot revoice it.");
  }

  if (sent.questions.length !== set.items.length) {
    return refuse(QUESTIONS_DIFFER);
  }

  const questions: { id: string; content: Json }[] = [];

  for (const [index, item] of set.items.entries()) {
    const next = sent.questions[index];

    if (next?.id !== item.id) {
      return refuse(QUESTIONS_DIFFER);
    }

    const checked = checkItemContent({
      allowUnchanged: true,
      inPlace: false,
      item,
      sent: next.content,
    });

    if ("ok" in checked) {
      return checked;
    }

    questions.push({ content: checked.after, id: item.id });
  }

  return { content, questions };
}
