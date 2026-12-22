import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { beforeEach, describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany, setAiPrice } from "../../_test-utils/company-learner";
import { requestCourse } from "./request-course";

/** The plan alone fills this limit. */
const FULL = 49;

function ticketProblem(organizationId: string) {
  return prisma.brandProblem.create({
    data: {
      answerable: false,
      identityKey: randomUUID(),
      language: "en",
      organizationId,
      summary: "Export my invoices",
      ticketCount: 4,
      title: "Export my invoices",
    },
  });
}

function owedAnswers(userId: string) {
  return prisma.followUp.findMany({ where: { kind: "answerBrandProblem", userId } });
}

describe("a course a company asks to have written", () => {
  beforeEach(() => setAiPrice());

  it("opens the same course however many times the problem is asked, and owes its writing", async () => {
    const { organizationId, owner } = await payingCompany();
    const problem = await ticketProblem(organizationId);
    await signInAs(owner);
    const ask = { problemId: problem.id };

    const first = await requestCourse({ ask, organizationId });
    const again = await requestCourse({ ask, organizationId });

    expect(first).toMatchObject({ status: "ready" });
    expect(again).toStrictEqual(first);

    await expect(owedAnswers(owner.id)).resolves.toMatchObject([
      { input: { problemId: problem.id } },
    ]);
  });

  it("writes what the team typed for customers, in a language the page has", async () => {
    const { organizationId, owner } = await payingCompany();
    await signInAs(owner);
    const ask = { language: "ja", words: "send a refund in one step" };

    const asked = await requestCourse({ ask, organizationId });

    await expect(
      prisma.course.findUnique({ where: { id: "courseId" in asked ? asked.courseId : "" } }),
    ).resolves.toMatchObject({
      language: "en",
      organizationId,
      title: "Send a refund in one step",
      visibility: "public",
    });
  });

  it("starts nothing for another company's problem, or past the monthly limit", async () => {
    const [mine, theirs] = await Promise.all([payingCompany({ limit: FULL }), payingCompany()]);
    const problem = await ticketProblem(theirs.organizationId);
    await signInAs(theirs.owner);

    await expect(
      requestCourse({ ask: { problemId: randomUUID() }, organizationId: theirs.organizationId }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(mine.owner);

    await expect(
      requestCourse({ ask: { problemId: problem.id }, organizationId: theirs.organizationId }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      requestCourse({
        ask: { language: "en", words: "bake bread" },
        organizationId: mine.organizationId,
      }),
    ).resolves.toStrictEqual({ status: "limitReached" });

    await expect(owedAnswers(mine.owner.id)).resolves.toStrictEqual([]);
  });
});
