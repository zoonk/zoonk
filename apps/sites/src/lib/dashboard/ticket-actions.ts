"use server";

import { importBrandTickets } from "@zoonk/core/brands/pages/tickets";
import { showChange } from "@zoonk/core/cache/show-change";
import { type Unchecked } from "@zoonk/utils/unchecked";

type Imported = Awaited<ReturnType<typeof importBrandTickets>>;

function showWhenImported(answer: Imported): Imported {
  if (answer.status === "imported") {
    showChange();
  }

  return answer;
}

/** Questions someone typed, one on each line. */
export async function addQuestionsAction(questions: Unchecked<string>) {
  return typeof questions === "string"
    ? showWhenImported(await importBrandTickets({ questions }))
    : { status: "invalid" as const };
}

export async function importTicketsAction(csv: Unchecked<string>) {
  return typeof csv === "string"
    ? showWhenImported(await importBrandTickets({ csv }))
    : { status: "invalid" as const };
}
