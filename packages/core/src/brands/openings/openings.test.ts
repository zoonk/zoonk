import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { Response as PageResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { closeMissingOpenings, listDueJobsPages, readJobsPage } from "./jobs-page";
import { readPosting } from "./read-posting";

const PAGE = { headers: { "content-type": "text/html" } };

/** What each address answers with; a missing one is gone. */
function serve(pages: Record<string, string>) {
  vi.mocked(fetch).mockImplementation(async (url) => {
    const html = typeof url === "string" ? pages[url] : undefined;

    return html === undefined
      ? new PageResponse("gone", { status: 404 })
      : new PageResponse(html, PAGE);
  });
}

function job({
  text = "You answer riders.",
  title = "Support Mechanic",
  validThrough,
}: { text?: string; title?: string; validThrough?: string } = {}) {
  const data = { "@type": "JobPosting", description: text, title, validThrough };
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
}

function list(...urls: string[]) {
  return urls.map((url) => `<a href="${url}">Job</a>`).join("");
}

async function hiringCompany() {
  const jobsUrl = `https://halden-${randomUUID()}.com/careers`;
  const { organization } = await brandSiteFixture({ site: { jobsUrl } });

  return { jobsUrl, mechanic: `${jobsUrl}/mechanic`, organizationId: organization.id };
}

function readOpenings(organizationId: string) {
  return prisma.brandOpening.findMany({ orderBy: { slug: "asc" }, where: { organizationId } });
}

describe("Openings from a company's jobs page", () => {
  it("adds a job once, updates it when its posting changes and closes it when it's gone", async () => {
    const { jobsUrl, mechanic, organizationId } = await hiringCompany();
    serve({ [jobsUrl]: list(mechanic), [mechanic]: job() });

    await expect(readJobsPage(organizationId)).resolves.toStrictEqual({
      due: [mechanic],
      listed: [mechanic],
    });

    await Promise.all([
      readPosting({ organizationId, url: mechanic }),
      readPosting({ organizationId, url: mechanic }),
    ]);

    await expect(readOpenings(organizationId)).resolves.toMatchObject([
      { applyUrl: mechanic, slug: "support-mechanic", status: "open", title: "Support Mechanic" },
    ]);

    await expect(readJobsPage(organizationId)).resolves.toStrictEqual({
      due: [],
      listed: [mechanic],
    });

    serve({ [mechanic]: job({ text: "You lead a team.", title: "Lead Mechanic" }) });
    await readPosting({ organizationId, url: mechanic });

    await expect(readOpenings(organizationId)).resolves.toMatchObject([
      { slug: "support-mechanic", status: "open", title: "Lead Mechanic" },
    ]);

    serve({});

    await expect(readPosting({ organizationId, url: mechanic })).resolves.toStrictEqual({
      status: "closed",
    });
  });

  it("closes nothing when the page shows no jobs, and never one added by hand", async () => {
    const { jobsUrl, mechanic, organizationId } = await hiringCompany();

    await prisma.brandOpening.createMany({
      data: [
        { applyUrl: mechanic, postingUrl: mechanic, slug: "listed", title: "Listed" },
        { applyUrl: "https://apply.com", slug: "by-hand", title: "By hand" },
      ].map((opening) => ({ ...opening, organizationId })),
    });

    serve({ [jobsUrl]: "<p>We'll be back soon.</p>" });

    await expect(readJobsPage(organizationId)).resolves.toMatchObject({ listed: null });

    await closeMissingOpenings({ listed: [], organizationId });
    const before = await readOpenings(organizationId);

    expect(before.map(({ status }) => status)).toStrictEqual(["open", "open"]);

    await closeMissingOpenings({ listed: [`${jobsUrl}/other`], organizationId });
    const after = await readOpenings(organizationId);

    expect(after.map(({ slug, status }) => [slug, status])).toStrictEqual([
      ["by-hand", "open"],
      ["listed", "closed"],
    ]);
  });

  it("keeps the company's own words and closing, and still reads the posting", async () => {
    const { mechanic, organizationId } = await hiringCompany();
    serve({ [mechanic]: job() });
    await readPosting({ organizationId, url: mechanic });

    await prisma.brandOpening.updateMany({
      data: { editedAt: new Date(), status: "closed", title: "Bike whisperer" },
      where: { organizationId },
    });

    serve({ [mechanic]: job({ text: "New words.", title: "Mechanic II" }) });
    await readPosting({ organizationId, url: mechanic });

    const [opening] = await prisma.brandOpening.findMany({
      include: { source: true },
      where: { organizationId },
    });

    expect(opening).toMatchObject({
      source: { extractedText: "New words." },
      status: "closed",
      title: "Bike whisperer",
    });
  });

  it("adds no job that's over, and asks only for companies that pay", async () => {
    const [paying, free] = await Promise.all([hiringCompany(), hiringCompany()]);
    serve({ [paying.mechanic]: job({ validThrough: "2020-01-01" }) });

    await expect(
      readPosting({ organizationId: paying.organizationId, url: paying.mechanic }),
    ).resolves.toStrictEqual({ status: "closed" });

    await expect(readOpenings(paying.organizationId)).resolves.toStrictEqual([]);

    await prisma.subscription.create({
      data: {
        plan: "brand",
        provider: "stripe",
        referenceId: paying.organizationId,
        status: "active",
      },
    });

    const due = await listDueJobsPages();

    expect(due).toContain(paying.organizationId);
    expect(due).not.toContain(free.organizationId);
  });
});
