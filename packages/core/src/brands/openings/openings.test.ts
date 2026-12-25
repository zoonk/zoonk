import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { Response as PageResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { getBrandOpening, listBrandOpenings } from "./get-openings";
import { closeMissingOpenings, listDueJobsPages, readJobsPage, saveJobsPage } from "./jobs-page";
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
  const domain = `halden-${randomUUID()}.com`;
  const jobsUrl = `https://${domain}/careers`;
  const { organization } = await brandSiteFixture({ site: { jobsUrl } });

  await db
    .update(tables.organizations)
    .set({ domain })
    .where(eq(tables.organizations.id, organization.id));

  return { jobsUrl, mechanic: `${jobsUrl}/mechanic`, organizationId: organization.id };
}

function readOpenings(organizationId: string) {
  return db.query.brandOpenings.findMany({ orderBy: { slug: "asc" }, where: { organizationId } });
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

  it("reads the job board its own page links to, and never follows one elsewhere", async () => {
    const { jobsUrl, organizationId } = await hiringCompany();
    const board = "https://jobs.lever.co/halden";

    serve({ [board]: list(`${board}/1`, "https://jobs.lever.co/rival/2"), [jobsUrl]: list(board) });

    await expect(readJobsPage(organizationId)).resolves.toMatchObject({ listed: [`${board}/1`] });

    vi.mocked(fetch).mockResolvedValue(
      new PageResponse(null, {
        headers: { location: "https://rival.example/careers" },
        status: 302,
      }),
    );

    await expect(readJobsPage(organizationId)).rejects.toThrow("Refused a redirect");
  });

  it("closes nothing when the page shows no jobs, and never one added by hand", async () => {
    const { jobsUrl, mechanic, organizationId } = await hiringCompany();

    await db.insert(tables.brandOpenings).values(
      [
        { applyUrl: mechanic, postingUrl: mechanic, slug: "listed", title: "Listed" },
        { applyUrl: "https://apply.example", slug: "by-hand", title: "By hand" },
      ].map((opening) => ({ ...opening, organizationId })),
    );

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

    await db
      .update(tables.brandOpenings)
      .set({ editedAt: new Date(), status: "closed", title: "Bike whisperer" })
      .where(eq(tables.brandOpenings.organizationId, organizationId));

    serve({ [mechanic]: job({ text: "New words.", title: "Mechanic II" }) });
    await readPosting({ organizationId, url: mechanic });

    const [opening] = await db.query.brandOpenings.findMany({
      where: { organizationId },
      with: { source: true },
    });

    expect(opening).toMatchObject({
      source: { extractedText: "New words." },
      status: "closed",
      title: "Bike whisperer",
    });
  });

  it("reads the page a company says its jobs are on, and closes what it brought when it's taken out", async () => {
    const { jobsUrl, mechanic, organizationId } = await hiringCompany();
    const { user } = await brandMemberFixture({ organizationId, role: "admin" });

    await Promise.all([
      signInAs(user),
      db
        .insert(tables.subscriptions)
        .values({ plan: "brand", referenceId: organizationId, status: "active" }),
    ]);

    const userId = user.id;

    await expect(
      saveJobsPage({ organizationId, url: "https://rival.example/careers" }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(saveJobsPage({ organizationId, url: jobsUrl })).resolves.toMatchObject({
      status: "saved",
    });

    await expect(
      db.query.followUps.findMany({ where: { kind: "readJobsPage", userId } }),
    ).resolves.toMatchObject([{ input: { organizationId } }]);

    await db.insert(tables.brandOpenings).values(
      [
        { applyUrl: mechanic, postingUrl: mechanic, slug: "listed", title: "Listed" },
        { applyUrl: "https://apply.example", slug: "by-hand", title: "By hand" },
      ].map((opening) => ({ ...opening, organizationId })),
    );

    await saveJobsPage({ organizationId, url: null });

    await expect(readOpenings(organizationId)).resolves.toMatchObject([
      { slug: "by-hand", status: "open" },
      { slug: "listed", status: "closed" },
    ]);
  });

  it("adds no job that's over, and asks only for companies that pay", async () => {
    const [paying, free] = await Promise.all([hiringCompany(), hiringCompany()]);
    serve({ [paying.mechanic]: job({ validThrough: "2020-01-01" }) });

    await expect(
      readPosting({ organizationId: paying.organizationId, url: paying.mechanic }),
    ).resolves.toStrictEqual({ status: "closed" });

    await expect(readOpenings(paying.organizationId)).resolves.toStrictEqual([]);

    await db
      .insert(tables.subscriptions)
      .values({
        plan: "brand",
        provider: "stripe",
        referenceId: paying.organizationId,
        status: "active",
      });

    const due = await listDueJobsPages();

    expect(due).toContain(paying.organizationId);
    expect(due).not.toContain(free.organizationId);
  });

  it("shows open jobs on a public page, still finds a closed one, and nothing of a private page", async () => {
    const [open, hidden] = await Promise.all([
      brandSiteFixture(),
      brandSiteFixture({ site: { claimedAt: null } }),
    ]);

    await db.insert(tables.brandOpenings).values(
      [
        { asks: { en: ["Clear writing"] }, organizationId: open.organization.id, slug: "a" },
        { organizationId: open.organization.id, slug: "b", status: "closed" as const },
        { organizationId: hidden.organization.id, slug: "c" },
      ].map((opening) => ({ ...opening, applyUrl: "https://apply.example", title: "Mechanic" })),
    );

    const brandSlug = open.organization.slug;

    await expect(listBrandOpenings(brandSlug)).resolves.toMatchObject([{ slug: "a" }]);
    await expect(listBrandOpenings(hidden.organization.slug)).resolves.toBeNull();

    await expect(
      getBrandOpening({ brandSlug, language: "en", openingSlug: "a" }),
    ).resolves.toMatchObject({ asks: ["Clear writing"], isOpen: true });

    await expect(
      getBrandOpening({ brandSlug, language: "pt", openingSlug: "a" }),
    ).resolves.toMatchObject({ asks: [] });

    await expect(
      getBrandOpening({ brandSlug, language: "en", openingSlug: "b" }),
    ).resolves.toMatchObject({ isOpen: false });
  });
});
