import "server-only";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { notFound, unauthorized } from "next/navigation";

/** For a page inside a company, in place of `notFound()`: whoever's session ended logs in and comes back to it. */
export async function missing(): Promise<never> {
  return (await getMyCompanies()) ? notFound() : unauthorized();
}

/** A page whose reader may not open it answers as one that isn't there. */
export function readyOrMissing<Data>(answer: TeamsAnswer<Data>): Data {
  if (answer.status === "unauthorized") {
    unauthorized();
  }

  return answer.status === "ready" ? answer.data : notFound();
}
