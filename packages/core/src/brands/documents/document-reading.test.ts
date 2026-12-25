import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { type BrandDocumentAudience } from "@zoonk/db/enums";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSite, helpPage } from "./_test-utils/fake-site";
import { finishDocumentReading, listDueDocuments, startDocumentReading } from "./document-reading";
import { readDocumentAddress } from "./read-document-address";

async function documentOf({
  audience = "public",
  url,
}: {
  audience?: BrandDocumentAudience;
  url: string;
}) {
  const { organization } = await brandSiteFixture();
  await subscriptionFixture({ plan: "brand", referenceId: organization.id });

  return db
    .insert(tables.brandDocuments)
    .values({ audience, organizationId: organization.id, origin: "site", title: "Help", url })
    .returning()
    .then(foundRow);
}

async function readAddress(address: Parameters<typeof documentOf>[0]) {
  const { id } = await documentOf(address);
  return read(id);
}

/** One run of the document's workflow, without its scans. */
async function read(documentId: string) {
  const runId = randomUUID();
  const document = await startDocumentReading({ documentId, runId });

  if (!document) {
    return null;
  }

  const outcome = await readDocumentAddress({ document, documentId, runId });
  await finishDocumentReading({ documentId, outcome, runId });

  return db.query.brandDocuments
    .findFirst({ where: { id: documentId }, with: { sources: { with: { source: true } } } })
    .then(foundRow);
}

function pagesOf(document: Awaited<ReturnType<typeof read>>) {
  return (document?.sources ?? [])
    .map(({ source }) => source)
    .toSorted((a, b) => (a.url ?? "").localeCompare(b.url ?? ""));
}

const REFUNDS = "Refunds take 30 days.";

function manyPages(count: number) {
  return Object.fromEntries(
    Array.from({ length: count }, (_, index) => [
      `/help/${index}`,
      helpPage({ text: `Answer number ${index}.`, title: `Question ${index}` }),
    ]),
  );
}

describe("reading a company's site", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads a 600-page help center whole, each page on its own", async () => {
    const site = fakeSite();
    site.publish({ "/help": helpPage({ text: "Start here.", title: "Help" }), ...manyPages(599) });

    const document = await readAddress({ url: `${site.origin}/help` });

    expect(document).toMatchObject({ pagesFound: null, problem: null, state: "ready" });
    expect(document?.sources).toHaveLength(600);
    expect(new Set(pagesOf(document).map((page) => page.contentHash)).size).toBe(600);
  });

  it("stops at its page limit and says how many there are", async () => {
    const site = fakeSite();
    site.publish(manyPages(1100));

    const document = await readAddress({ url: `${site.origin}/help/0` });

    expect(document?.sources).toHaveLength(1);

    const whole = await readAddress({ url: `${site.origin}/help` });

    expect(whole?.pagesFound).toBe(1100);
    expect(whole?.sources.length).toBeGreaterThanOrEqual(1000);
    expect(whole?.sources.length).toBeLessThan(1010);
  });

  it("follows links when the site has no map, and stays in its section", async () => {
    const site = fakeSite();
    site.serve("/help", helpPage({ links: ["/help/chain", "/shop"], text: "Hi.", title: "Help" }));

    site.serve(
      "/help/chain",
      helpPage({ links: ["/help/brakes"], text: "Chain.", title: "Chain" }),
    );

    site.serve("/help/brakes", helpPage({ text: "Brakes.", title: "Brakes" }));
    site.serve("/shop", helpPage({ text: "Buy.", title: "Shop" }));

    const document = await readAddress({ url: `${site.origin}/help` });

    expect(pagesOf(document).map((page) => page.title)).toStrictEqual(["Help", "Brakes", "Chain"]);
  });

  it("says a site keeps us out, and asks it only a few times", async () => {
    const site = fakeSite();

    site.publish(
      Object.fromEntries(Object.keys(manyPages(300)).map((path) => [path, { status: 403 }])),
    );

    const document = await readAddress({ url: `${site.origin}/help` });

    expect(document).toMatchObject({ problem: "blocked", sources: [], state: "failed" });
    expect(site.asked().length).toBeLessThan(40);
  });

  it("stays out of what the site asks readers to stay out of", async () => {
    const site = fakeSite();

    site.publish({
      "/help/chain": helpPage({ text: "Chain.", title: "Chain" }),
      "/help/drafts": helpPage({ text: "Draft.", title: "Draft" }),
    });

    site.serve("/robots.txt", "User-agent: *\nDisallow: /help/drafts");

    const document = await readAddress({ url: `${site.origin}/help` });

    expect(pagesOf(document).map((page) => page.title)).toStrictEqual(["Chain"]);
    expect(site.asked()).not.toContain(`${site.origin}/help/drafts`);
  });

  it("never follows a page that starts sending readers inside a network", async () => {
    const site = fakeSite();
    site.publish({ "/help": helpPage({ text: REFUNDS, title: "Refunds" }) });
    const { id } = await documentOf({ url: `${site.origin}/help` });
    await read(id);

    site.serve("/help", { location: "http://169.254.169.254/latest/meta-data" });
    const document = await read(id);

    expect(site.asked().filter((url) => url.includes("169.254"))).toStrictEqual([]);
    expect(pagesOf(document).map((page) => page.title)).toStrictEqual(["Refunds"]);
  });
});

describe("reading it again", () => {
  it("writes nothing for a page that says the same", async () => {
    const site = fakeSite();
    site.publish({ "/help/refunds": helpPage({ text: REFUNDS, title: "Refunds" }) });
    const { id } = await documentOf({ url: `${site.origin}/help` });
    const [before] = pagesOf(await read(id));
    const [after] = pagesOf(await read(id));

    expect(after).toStrictEqual({
      ...before,
      fetchedAt: after?.fetchedAt,
      updatedAt: after?.updatedAt,
    });
  });

  it("keeps both changes of a page that changed twice before anyone checked its lessons", async () => {
    const site = fakeSite();
    const url = "/help/refunds";
    site.publish({ [url]: helpPage({ text: REFUNDS, title: "Refunds" }) });
    const { id } = await documentOf({ url: `${site.origin}/help` });
    const [first] = pagesOf(await read(id));

    site.serve(url, helpPage({ text: "Refunds take 20 days.", title: "Refunds" }));
    await read(id);
    site.serve(url, helpPage({ text: "Refunds take 10 days.", title: "Refunds" }));
    const [last] = pagesOf(await read(id));

    expect(last?.unnoticedFromHash).toBe(first?.contentHash);

    expect(last?.unnoticedChanges?.split("\n")).toStrictEqual([
      `- ${REFUNDS}`,
      "+ Refunds take 20 days.",
      "- Refunds take 20 days.",
      "+ Refunds take 10 days.",
    ]);
  });

  it("drops a page that's gone and keeps one that only failed to answer", async () => {
    const site = fakeSite();

    site.publish({
      "/help/a": helpPage({ text: "Stays.", title: "Stays" }),
      "/help/b": helpPage({ text: "Fails.", title: "Fails" }),
      "/help/c": helpPage({ text: "Goes.", title: "Goes" }),
    });

    const { id } = await documentOf({ url: `${site.origin}/help` });
    await read(id);
    site.remove("/help/c");
    site.serve("/help/b", { status: 500 });

    expect(pagesOf(await read(id)).map((page) => page.title)).toStrictEqual(["Stays", "Fails"]);
  });

  it("keeps every page when the whole site stops answering", async () => {
    const site = fakeSite();
    site.publish({ "/help/a": helpPage({ text: "Stays.", title: "Stays" }) });
    const { id } = await documentOf({ url: `${site.origin}/help` });
    await read(id);
    site.publish({ "/help/a": { status: 403 } });

    const document = await read(id);

    expect(document).toMatchObject({ problem: "blocked", state: "failed" });
    expect(document?.sources).toHaveLength(1);
  });
});

describe("whose pages they are", () => {
  it("gives each company and each audience its own row for the same address", async () => {
    const site = fakeSite();
    site.publish({ "/help/a": helpPage({ text: "Same words.", title: "Same" }) });
    const url = `${site.origin}/help`;

    const documents = [
      await documentOf({ url }),
      await documentOf({ url }),
      await documentOf({ audience: "team", url }),
    ];

    const reads = await Promise.all(documents.map(({ id }) => read(id)));
    const pages = reads.map((document) => pagesOf(document)[0]);

    expect(new Set(pages.map((page) => page?.id)).size).toBe(3);
    expect(pages.map((page) => page?.visibility)).toStrictEqual(["public", "public", "private"]);

    expect(pages.map((page) => page?.organizationId)).toStrictEqual(
      documents.map(({ organizationId }) => organizationId),
    );
  });

  it("reads nothing its team keeps once the company stopped paying, nor what it took out", async () => {
    const { organization } = await brandSiteFixture();
    const url = "https://halden.example/help";

    const unpaid = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({
          audience: "team",
          organizationId: organization.id,
          origin: "site",
          title: "Help",
          url,
        })
        .returning(),
    );

    const archived = await documentOf({ url });

    await db
      .update(tables.brandDocuments)
      .set({ archivedAt: new Date() })
      .where(eq(tables.brandDocuments.id, archived.id));

    await expect(read(unpaid.id)).resolves.toBeNull();
    await expect(read(archived.id)).resolves.toBeNull();
  });
});

describe(listDueDocuments, () => {
  it("lists an address a week after its last reading, never a file", async () => {
    const site = fakeSite();
    site.publish({ "/help/a": helpPage({ text: "Stays.", title: "Stays" }) });
    const { id, organizationId } = await documentOf({ url: `${site.origin}/help` });

    const file = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({ organizationId, origin: "upload", state: "ready", title: "handbook.pdf" })
        .returning(),
    );

    await read(id);

    const now = Date.now();
    const DAY = 86_400_000;
    const soon = await listDueDocuments(new Date(now + 6 * DAY));
    const later = await listDueDocuments(new Date(now + 8 * DAY));

    expect(soon).not.toContain(id);
    expect(later).toContain(id);
    expect(later).not.toContain(file.id);
  });

  it("reaches a paying company's address past everything of companies that stopped paying", async () => {
    const [{ organization }, paying] = await Promise.all([
      brandSiteFixture(),
      documentOf({ url: "https://halden.example/help" }),
    ]);

    await db
      .insert(tables.brandDocuments)
      .values(
        Array.from({ length: 200 }, (_, index) => ({
          nextReadAt: new Date(0),
          organizationId: organization.id,
          origin: "site" as const,
          state: "ready" as const,
          title: `Help ${index}`,
        })),
      );

    await db
      .update(tables.brandDocuments)
      .set({ nextReadAt: new Date(1), state: "ready" })
      .where(eq(tables.brandDocuments.id, paying.id));

    await expect(listDueDocuments()).resolves.toContain(paying.id);
  });

  it("reads a new file first, and one that waited for its company's limit last", async () => {
    const { id: overdue, organizationId } = await documentOf({
      url: "https://halden.example/help",
    });

    const file = { organizationId, origin: "upload" as const, title: "handbook.pdf" };

    const [waiting, unread] = await Promise.all([
      db.insert(tables.brandDocuments).values(file).returning().then(foundRow),
      db.insert(tables.brandDocuments).values(file).returning().then(foundRow),
      db
        .update(tables.brandDocuments)
        .set({ nextReadAt: new Date(1), state: "ready" })
        .where(eq(tables.brandDocuments.id, overdue))
        .returning()
        .then(foundRow),
    ]);

    const runId = randomUUID();
    await startDocumentReading({ documentId: waiting.id, runId });

    await finishDocumentReading({ documentId: waiting.id, outcome: { status: "waiting" }, runId });

    const ours = new Set([overdue, unread.id, waiting.id]);
    const due = await listDueDocuments();

    expect(due.filter((id) => ours.has(id))).toStrictEqual([unread.id, overdue, waiting.id]);
  });
});
