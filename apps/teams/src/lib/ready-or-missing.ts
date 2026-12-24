import "server-only";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { notFound } from "next/navigation";

/** A page whose reader may not open it answers as one that isn't there. */
export function readyOrMissing<Data>(answer: TeamsAnswer<Data>): Data {
  return answer.status === "ready" ? answer.data : notFound();
}
