import "server-only";
import { prisma } from "@zoonk/db";
import { readAiPrice } from "./_utils/ai-price";
import { holdCompanyWork } from "./hold-company-work";

/** Naming an answer's lessons, their order and what each covers. */
const ANSWER_MICROS = 60_000;

/**
 * For the run that writes a course its company asked for. While the company's limit is full, or once
 * its plan ended, the run waits and the follow-up that owes it stays.
 */
export async function holdAnswerWork(
  courseId: string,
): Promise<{ holdId: string | null; status: "ready" } | { status: "waiting" }> {
  const course = await prisma.orm.public.Course.where({ id: courseId }).first();
  const organizationId = course?.organizationId;

  if (!organizationId || readAiPrice() === null) {
    return { holdId: null, status: "ready" };
  }

  const work = await holdCompanyWork({
    costMicros: ANSWER_MICROS,
    id: `answer:${courseId}`,
    organizationId,
  });

  return work.status === "held" ? { holdId: work.holdId, status: "ready" } : { status: "waiting" };
}
