import { prisma } from "@zoonk/db";
import { type BrandDocumentAudience } from "@zoonk/db/enums";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { Response, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { startDocumentReading } from "./start-document-reading";

vi.mock("undici", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetch: vi.fn(),
}));

const WORDS = "Count the links on the old chain, then set the new one beside it. ".repeat(3);

async function addressOf(audience: BrandDocumentAudience) {
  const { organization } = await brandSiteFixture();

  await prisma.subscription.create({
    data: { plan: "brand", referenceId: organization.id, status: "active" },
  });

  return prisma.brandDocument.create({
    data: {
      audience,
      organizationId: organization.id,
      origin: "site",
      title: "halden.example/help",
      url: "https://halden.example/help",
    },
  });
}

async function read(documentId: string) {
  const runId = await startDocumentReading({ id: documentId, input: { documentId }, revision: 0 });
  await getRun(runId).returnValue;

  return prisma.brandDocument.findUniqueOrThrow({
    include: { _count: { select: { sources: true } } },
    where: { id: documentId },
  });
}

describe("reading a company's document", () => {
  it("reads its address and is ready", async () => {
    vi.mocked(fetch).mockImplementation(async (input) =>
      input === "https://halden.example/help"
        ? new Response(`<main><h1>Help</h1><p>${WORDS}</p></main>`, {
            headers: { "content-type": "text/html" },
          })
        : new Response("", { status: 404 }),
    );

    const { id } = await addressOf("public");

    await expect(read(id)).resolves.toMatchObject({
      _count: { sources: 1 },
      problem: null,
      runId: null,
      state: "ready",
    });
  });

  it("says why when the site keeps us out", async () => {
    vi.mocked(fetch).mockImplementation(async () => new Response("", { status: 403 }));
    const { id } = await addressOf("team");

    await expect(read(id)).resolves.toMatchObject({ problem: "blocked", state: "failed" });
  });
});
