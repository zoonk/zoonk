"use server";

import { type LineAsk, suggestLine } from "@zoonk/core/brands/courses/suggest-line";

export async function suggestLineAction(ask: LineAsk) {
  return suggestLine({ ask });
}
