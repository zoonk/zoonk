import { db, eq, matching, tables } from "@zoonk/db";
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
      db.query.brandProblems.findFirst({ where: { id: problem.id } }),
    ).resolves.toMatchObject({ courseId: problem.courseId, ticketCount: 2 });

    await expect(
      db.$count(tables.brandProblems, eq(tables.brandProblems.organizationId, organizationId)),
    ).resolves.toBe(2);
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

    await db
      .update(tables.brandProblems)
      .set({ ticketCount: 40 })
      .where(eq(tables.brandProblems.id, problem.id));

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

    await db
      .update(tables.verifications)
      .set({ expiresAt: new Date(0) })
      .where(
        matching.verifications({
          expiresAt: { lt: new Date(Date.now() + MS_PER_HOUR) },
          identifier: `brand-tickets:${organizationId}`,
        }),
      );

    await expect(send()).resolves.toMatchObject({
      grouped: [{ count: 1, title: "Export my invoices" }],
      status: "imported",
    });

    await expect(send()).resolves.toStrictEqual({ status: "limited" });

    await expect(
      db.query.brandProblems.findFirst({ where: { id: problem.id } }),
    ).resolves.toMatchObject({ ticketCount: 0 });
  });

  it("adds the questions someone types to what's counted, before their academy is live", async () => {
    const { owner, organization, problem } = await brandSiteFixture({ site: { state: "found" } });
    await signInAs(owner);
    const organizationId = organization.id;

    await db
      .update(tables.brandProblems)
      .set({ ticketCount: 4 })
      .where(eq(tables.brandProblems.id, problem.id));

    group
      .mockReset()
      .mockResolvedValue({
        data: { groups: [{ existing: 0, tickets: [0, 1], title: problem.title }] },
        provenance: { generatedAt: new Date(), model: "test", promptVersion: "one", runId: "run" },
      });

    const ask = (questions: string) => importBrandTickets({ organizationId, questions });

    await expect(ask(" \n--\n")).resolves.toStrictEqual({ status: "invalid" });

    await expect(
      ask("Can I freeze it, and how?\n\nWill it keep? Ask ana@halden.example"),
    ).resolves.toMatchObject({ read: 2, status: "imported", total: 2 });

    expect(group).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ tickets: ["Can I freeze it, and how?", "Will it keep? Ask"] }),
    );

    await expect(ask("Which one is gluten free?")).resolves.toMatchObject({ status: "imported" });

    await expect(
      db.query.brandProblems.findFirst({ where: { id: problem.id } }),
    ).resolves.toMatchObject({ ticketCount: 7 });

    const provenance = {
      generatedAt: new Date(),
      model: "test",
      promptVersion: "one",
      runId: "run",
    };

    const send = () => importBrandTickets({ csv: "subject\nWhere is my order", organizationId });

    group
      .mockResolvedValueOnce({ data: { groups: [] }, provenance })
      .mockResolvedValueOnce({
        data: { groups: [{ existing: null, tickets: [0], title: "Follow my order" }] },
        provenance,
      });

    // A file with nothing to use changes nothing, and one that has something replaces the last file.
    await send();

    await expect(
      db.query.brandProblems.findFirst({ where: { id: problem.id } }),
    ).resolves.toMatchObject({ ticketCount: 7 });

    await db
      .update(tables.verifications)
      .set({ expiresAt: new Date(0) })
      .where(matching.verifications({ identifier: { like: `%${organizationId}%` } }));

    await expect(send()).resolves.toMatchObject({ status: "imported" });

    await expect(
      db.query.brandProblems.findFirst({ where: { id: problem.id } }),
    ).resolves.toMatchObject({ ticketCount: 3 });
  });
});
