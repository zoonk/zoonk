"use server";

import { importBrandTickets } from "@zoonk/core/brands/pages/tickets";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function importTicketsAction(csv: Unchecked<string>) {
  return typeof csv === "string" ? importBrandTickets({ csv }) : { status: "invalid" as const };
}
