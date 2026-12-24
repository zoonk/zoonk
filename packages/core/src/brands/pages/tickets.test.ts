import { and, countRows, found, prisma } from "@zoonk/db";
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
          { existing: 0, tickets: [0, 1], title: problem.title },
          { existing: null, tickets: [2], title: "Export my invoices" },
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
      prisma.orm.public.BrandProblem.where({ id: problem.id }).first(),
    ).resolves.toMatchObject({ courseId: problem.courseId, starterPosition: 0, ticketCount: 2 });

    await expect(countRows(prisma.orm.public.BrandProblem.where({ organizationId }))).resolves.toBe(
      2,
    );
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

    await found(
      prisma.orm.public.BrandProblem.where({ id: problem.id }).updateAll({ ticketCount: 40 }),
    );

    group.mockRejectedValueOnce(new Error("Model unavailable")).mockResolvedValue({
      data: {
        groups: [
          { existing: null, tickets: [0], title: "Find Maria's late invoice" },
          { existing: null, tickets: [1], title: "Export my invoices" },
        ],
      },
      provenance,
    });

    await expect(send()).rejects.toThrow("Model unavailable");
    await expect(send()).resolves.toStrictEqual({ status: "limited" });

    await prisma.orm.public.Verification.where((row) =>
      and(
        row.expiresAt.lt(new Date(Date.now() + MS_PER_HOUR)),
        row.identifier.eq(`brand-tickets:${organizationId}`),
      ),
    ).updateAndCount({ expiresAt: new Date(0) });

    await expect(send()).resolves.toMatchObject({
      grouped: [{ count: 1, title: "Export my invoices" }],
      status: "imported",
    });

    await expect(send()).resolves.toStrictEqual({ status: "limited" });

    await expect(
      prisma.orm.public.BrandProblem.where({ id: problem.id }).first(),
    ).resolves.toMatchObject({ ticketCount: 0 });
  });
});
