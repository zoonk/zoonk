import "server-only";
import { type TransactionClient, type prisma } from "@zoonk/db";
import { hasWritingTasks } from "../../stops/_utils/path-facts";
import { type OnboardingStepKey } from "../catalog";
import { type MissingSteps } from "./mission-states";

/** An essay exists for a learner with no exam yet, and for one whose exams have writing. */
export async function loadMissingSteps(
  client: TransactionClient | typeof prisma,
  userId: string,
): Promise<MissingSteps> {
  const exams = await client.orm.public.Goal.where({
    kind: "exam",
    status: "active",
    userId,
  }).all();

  if (exams.length === 0) {
    return new Set();
  }

  const writing = await Promise.all(exams.map((goal) => hasWritingTasks({ client, goal })));

  return new Set<OnboardingStepKey>(writing.some(Boolean) ? [] : ["essay"]);
}
