"use server";

import { importBrandTickets } from "@zoonk/core/brands/pages/tickets";
import { type Unchecked } from "@zoonk/utils/unchecked";

/** Questions someone typed, one on each line. */
export async function addQuestionsAction(questions: Unchecked<string>) {
  return typeof questions === "string"
    ? importBrandTickets({ questions })
    : { status: "invalid" as const };
}

export async function importTicketsAction(csv: Unchecked<string>) {
  return typeof csv === "string" ? importBrandTickets({ csv }) : { status: "invalid" as const };
}
