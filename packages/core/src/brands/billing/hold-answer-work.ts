import "server-only";
import { prisma } from "@zoonk/db";
import { readAiPrice } from "./_utils/ai-price";
import { holdCompanyWork } from "./hold-company-work";

/** Naming an answer's lessons, their order and what each covers. */
const ANSWER_MICROS = 60_000;

async function findPayer({ id, kind }: CompanyAsk): Promise<string | null> {
  const asked =
    kind === "team"
      ? await prisma.course.findUnique({ select: { organizationId: true }, where: { id } })
      : await prisma.brandProblem.findUnique({ select: { organizationId: true }, where: { id } });

  return asked?.organizationId ?? null;
}

/** A course a company asked to have written: a problem's answer, or one for its team alone. */
export type CompanyAsk = { id: string; kind: "problem" | "team" };

/**
 * For the run that writes a course its company asked for. While the company's limit is full, or once
 * its plan ended, the run waits and the follow-up that owes it stays.
 */
export async function holdAnswerWork(
  asked: CompanyAsk,
): Promise<{ holdId: string | null; status: "ready" } | { status: "waiting" }> {
  const organizationId = await findPayer(asked);

  if (!organizationId || readAiPrice() === null) {
    return { holdId: null, status: "ready" };
  }

  const work = await holdCompanyWork({
    costMicros: ANSWER_MICROS,
    id: `answer:${asked.id}`,
    organizationId,
  });

  return work.status === "held" ? { holdId: work.holdId, status: "ready" } : { status: "waiting" };
}
