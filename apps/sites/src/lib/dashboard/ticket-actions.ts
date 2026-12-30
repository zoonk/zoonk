"use server";

import { importBrandTickets } from "@zoonk/core/brands/pages/tickets";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { showChange } from "./show-change";

export async function importTicketsAction(csv: Unchecked<string>) {
  if (typeof csv !== "string") {
    return { status: "invalid" as const };
  }

  const answer = await importBrandTickets({ csv });

  if (answer.status === "imported") {
    showChange();
  }

  return answer;
}
