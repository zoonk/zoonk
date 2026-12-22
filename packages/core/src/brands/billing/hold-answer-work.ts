import "server-only";
import { prisma } from "@zoonk/db";
import { readAiPrice } from "./_utils/ai-price";
import { holdCompanyWork } from "./hold-company-work";

/** Naming an answer's lessons, their order and what each covers. */
const ANSWER_MICROS = 60_000;

/**
 * For the run that answers a problem its company asked to have answered. While the company's limit
 * is full, or once its plan ended, the run waits and the follow-up that owes it stays.
 */
export async function holdAnswerWork(
  problemId: string,
): Promise<{ holdId: string | null; status: "ready" } | { status: "waiting" }> {
  const problem = await prisma.brandProblem.findUnique({
    select: { organizationId: true },
    where: { id: problemId },
  });

  if (!problem || readAiPrice() === null) {
    return { holdId: null, status: "ready" };
  }

  const work = await holdCompanyWork({
    costMicros: ANSWER_MICROS,
    id: `answer:${problemId}`,
    organizationId: problem.organizationId,
  });

  return work.status === "held" ? { holdId: work.holdId, status: "ready" } : { status: "waiting" };
}
