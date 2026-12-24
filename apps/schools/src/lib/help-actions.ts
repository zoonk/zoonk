"use server";

import { type AskedZoonk, askZoonk } from "@zoonk/core/schools/schools/ask-zoonk";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function askZoonkAction(sent: Unchecked<AskedZoonk>): Promise<boolean> {
  return askZoonk(sent, "web");
}
