"use server";

import { type LineAsk, suggestLine } from "@zoonk/core/brands/courses/suggest-line";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function suggestLineAction(ask: Unchecked<LineAsk>) {
  return suggestLine({ ask });
}
