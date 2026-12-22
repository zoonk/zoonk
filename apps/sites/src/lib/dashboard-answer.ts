import "server-only";
import { notFound } from "next/navigation";

/**
 * The dashboard's frame already turned away anyone who isn't on the team, so what's left is a record
 * this company doesn't have, or a membership that ended a moment ago.
 */
export function readyOrMissing<Answer extends { status: string }>(
  answer: Answer,
): Exclude<Answer, { status: "forbidden" | "notFound" | "unauthorized" }> {
  if (["forbidden", "notFound", "unauthorized"].includes(answer.status)) {
    notFound();
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The three refusals ended above.
  return answer as Exclude<Answer, { status: "forbidden" | "notFound" | "unauthorized" }>;
}

type SearchValue = string[] | string | undefined;

export function toSearchText(value: SearchValue): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** What a page number in an address asks for; core reads anything else as the first page. */
export function toPageNumber(value: SearchValue): number | undefined {
  return typeof value === "string" ? Number(value) : undefined;
}
