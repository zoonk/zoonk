import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { ticketSubjects } from "./ticket-subjects";
import { importBrandTickets } from "./tickets";

const group = vi.hoisted(() => vi.fn());
vi.mock("@zoonk/ai/tasks/brands/group-brand-tickets", () => ({ groupBrandTickets: group }));

describe("Ticket imports", () => {
  it("samples across the file and strips names, order numbers, email and links before sending subjects", () => {
    const csv = [
      "requester_name,subject,description",
      "ana,ana needs a receipt for #A8924 sent to ana@elmpond.com,body",
      ...Array.from({ length: 200 }, () => "Ben,change the billing address for Ben,body"),
      "May,download an invoice https://elmpond.com/me,body",
    ].join("\n");

    const sample = ticketSubjects(csv);

    expect(sample?.tickets).toHaveLength(100);
    expect(sample?.total).toBe(202);
    expect(sample?.tickets[0]).toContain("receipt");
    expect(sample?.tickets.at(-1)).toContain("download");
    expect(sample?.tickets.join(" ")).not.toMatch(/ana|ben|may|body|@|8924|elmpond/iu);
  });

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
});
