import "server-only";
import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import { notFound } from "next/navigation";

/** A page whose reader may not open it answers as one that isn't there. */
export function readyOrMissing<Data>(answer: SchoolAnswer<Data>): Data {
  return answer.status === "ready" ? answer.data : notFound();
}
