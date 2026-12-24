import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { db, foundRow, tables } from "@zoonk/db";
import { type BrandDocumentAudience } from "@zoonk/db/enums";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import { openDocumentFile, saveDocumentFile } from "./document-file";

const PDF = "application/pdf";

function fixture(name: string) {
  return readFile(new URL(`../../library/sources/_test-fixtures/${name}`, import.meta.url));
}

async function fileDocument(audience: BrandDocumentAudience) {
  const { organization } = await brandSiteFixture();

  return db
    .insert(tables.brandDocuments)
    .values({ audience, organizationId: organization.id, origin: "upload", title: "handbook.pdf" })
    .returning()
    .then(foundRow);
}

async function send({
  bytes,
  contentType = "text/plain",
  document,
  readings = [],
}: {
  bytes: Uint8Array;
  contentType?: string;
  document: { id: string; organizationId: string };
  readings?: { index: number; text: string }[];
}) {
  const pathname = `sources/${document.organizationId}/${randomUUID()}`;
  keepPrivateBlobsInMemory({ [pathname]: { bytes: new Uint8Array(bytes), contentType } });

  const opened = await openDocumentFile({
    maxPages: 100,
    organizationId: document.organizationId,
    title: "handbook.pdf",
    url: pathname,
  });

  if (opened.status !== "opened") {
    return opened;
  }

  const saved = await saveDocumentFile({ documentId: document.id, file: opened.file, readings });

  const pages = await db.query.sources.findMany({
    where: { brandDocuments: { documentId: document.id } },
  });

  return { pages, saved, scan: opened.file.scan };
}

const text = (words: string) => new TextEncoder().encode(words);

describe("a company's file", () => {
  it("is only its team's when it's for the team, and keeps its page count", async () => {
    const document = await fileDocument("team");
    const bytes = await fixture("two-pages.pdf");

    await expect(send({ bytes, contentType: PDF, document })).resolves.toMatchObject({
      pages: [
        {
          kind: "upload",
          organizationId: document.organizationId,
          ownerId: null,
          structure: { pages: 2 },
          visibility: "private",
        },
      ],
      saved: true,
    });
  });

  it("stays one page when a newer file takes its place, and says what changed", async () => {
    const document = await fileDocument("public");
    await send({ bytes: text("Refunds take 30 days."), document });
    const sent = await send({ bytes: text("Refunds take 20 days."), document });

    expect(sent).toMatchObject({
      pages: [
        {
          extractedText: "Refunds take 20 days.",
          unnoticedChanges: "- Refunds take 30 days.\n+ Refunds take 20 days.",
          visibility: "public",
        },
      ],
    });
  });

  it("names the pages only an eye can read, and keeps what was read from them", async () => {
    const document = await fileDocument("team");
    const bytes = await fixture("typed-with-scan.pdf");
    const first = await send({ bytes, contentType: PDF, document });
    const [index = -1] = "scan" in first ? first.scan.indices : [];

    const readings = [{ index, text: "Approve refunds over 500." }];
    const read = await send({ bytes, contentType: PDF, document, readings });

    expect(index).toBeGreaterThanOrEqual(0);
    expect("pages" in read && read.pages[0]?.extractedText).toContain("Approve refunds over 500.");
  });

  it("isn't kept when there are no words in it, or its type isn't one we read", async () => {
    const document = await fileDocument("public");

    await expect(send({ bytes: text("---"), document })).resolves.toMatchObject({
      pages: [],
      saved: false,
    });

    await expect(
      send({ bytes: text("MZ"), contentType: "application/x-msdownload", document }),
    ).resolves.toStrictEqual({ problem: "unsupported", status: "failed" });
  });
});
