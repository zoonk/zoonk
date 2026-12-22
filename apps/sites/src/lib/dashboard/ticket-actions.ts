"use server";

import { importBrandTickets } from "@zoonk/core/brands/pages/tickets";

export async function importTicketsAction(csv: string) {
  return importBrandTickets({ csv });
}
