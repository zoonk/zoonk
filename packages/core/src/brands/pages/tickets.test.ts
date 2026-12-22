import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { importBrandTickets } from "./tickets";

const group = vi.hoisted(() => vi.fn());
vi.mock("@zoonk/ai/tasks/brands/group-brand-tickets", () => ({ groupBrandTickets: group }));

describe("Ticket imports", () => {
  it("counts a double submission once before payment and preserves the starter it matches", async () => {
    const { owner, organization, problem } = await brandSiteFixture();
    await signInAs(owner);
    const organizationId = organization.id;
    const csv = "subject,body\nlate invoice,private\noverdue,secret\nexport,other";

    group.mockResolvedValue({
      data: {
        groups: [
          { existing: 0, question: problem.title, tickets: [0, 1] },
          { existing: null, question: "How do I export?", tickets: [2] },
        ],
      },
      provenance: { generatedAt: new Date(), model: "test", promptVersion: "one", runId: "run" },
    });

    const results = await Promise.all([
      importBrandTickets({ csv, organizationId }),
      importBrandTickets({ csv, organizationId }),
    ]);

    expect(group).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        existing: [problem.title],
        tickets: ["late invoice", "overdue", "export"],
      }),
    );

    expect(results).toContainEqual(
      expect.objectContaining({ read: 3, status: "imported", total: 3 }),
    );

    await expect(
      prisma.brandProblem.findUnique({ where: { id: problem.id } }),
    ).resolves.toMatchObject({ courseId: problem.courseId, starterPosition: 0, ticketCount: 2 });

    await expect(prisma.brandProblem.count({ where: { organizationId } })).resolves.toBe(2);
  });

  it("takes the newest file's counts, never a customer's name, and a try that broke isn't the day's", async () => {
    const { owner, organization, problem } = await brandSiteFixture();
    await signInAs(owner);
    const organizationId = organization.id;

    const provenance = {
      generatedAt: new Date(),
      model: "test",
      promptVersion: "one",
      runId: "run",
    };

    const send = () => importBrandTickets({ csv, organizationId });
    const csv = "subject,requester\nInvoice for my shop is late,Maria Lopes\nExport,Ben";
    await prisma.brandProblem.update({ data: { ticketCount: 40 }, where: { id: problem.id } });

    group.mockRejectedValueOnce(new Error("Model unavailable")).mockResolvedValue({
      data: {
        groups: [
          { existing: null, question: "Why is Maria's invoice late?", tickets: [0] },
          { existing: null, question: "How do I export?", tickets: [1] },
        ],
      },
      provenance,
    });

    await expect(send()).rejects.toThrow("Model unavailable");
    await expect(send()).resolves.toStrictEqual({ status: "limited" });

    await prisma.verification.updateMany({
      data: { expiresAt: new Date(0) },
      where: {
        expiresAt: { lt: new Date(Date.now() + MS_PER_HOUR) },
        identifier: `brand-tickets:${organizationId}`,
      },
    });

    await expect(send()).resolves.toMatchObject({
      grouped: [{ count: 1, title: "How do I export?" }],
      status: "imported",
    });

    await expect(send()).resolves.toStrictEqual({ status: "limited" });

    await expect(
      prisma.brandProblem.findUnique({ where: { id: problem.id } }),
    ).resolves.toMatchObject({ ticketCount: 0 });
  });
});
