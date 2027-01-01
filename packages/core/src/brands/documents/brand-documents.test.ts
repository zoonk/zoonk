import { randomUUID } from "node:crypto";
import { del, setTtl } from "@vercel/blob";
import { type BrandSite, db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { SETUP_LIMITS } from "../_utils/setup";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { claimWebsiteSearch } from "../websites/website-searches";
import { addDocumentAddress, addDocumentFile } from "./add-brand-document";
import { finishDocumentReading, startDocumentReading } from "./document-reading";
import { getBrandDocument, listBrandDocuments } from "./list-brand-documents";
import { readDocumentAgain, skipUnreadPages } from "./read-document-again";

async function company({
  isSubscribed = true,
  state = "ready",
}: { isSubscribed?: boolean; state?: BrandSite["state"] } = {}) {
  const world = await brandSiteFixture({ site: { state } });
  const organizationId = world.organization.id;

  if (isSubscribed) {
    await subscriptionFixture({ plan: "brand", referenceId: organizationId });
  }

  const { user } = await brandMemberFixture({ organizationId, role: "member" });
  await signInAs(user);
  return { organizationId, user };
}

function readingsOwedTo(userId: string) {
  return db.query.followUps.findMany({
    columns: { input: true },
    where: { kind: "readBrandDocument", userId },
  });
}

const ADDRESS = "halden.example/help";

describe(addDocumentAddress, () => {
  it("adds an address a member typed, named after it, and has it read", async () => {
    const { organizationId, user } = await company();

    const added = await addDocumentAddress({
      input: { url: ADDRESS, use: "culture" },
      organizationId,
    });

    const documentId = added.status === "added" ? added.documentId : "";

    await expect(
      db.query.brandDocuments.findFirst({ where: { id: documentId } }),
    ).resolves.toMatchObject({
      audience: "public",
      organizationId,
      origin: "site",
      state: "owed",
      title: ADDRESS,
      topic: "culture",
      url: `https://${ADDRESS}`,
    });

    await expect(readingsOwedTo(user.id)).resolves.toStrictEqual([{ input: { documentId } }]);
  });

  it("refuses one nobody outside could open, and one it already reads for the same people", async () => {
    const { organizationId } = await company();

    const add = (url: string, use = "product") =>
      addDocumentAddress({ input: { url, use }, organizationId });

    await expect(add("http://10.0.0.8/wiki")).resolves.toStrictEqual({ status: "invalid" });

    const added = await add(ADDRESS);

    await expect(add(`www.${ADDRESS}/`)).resolves.toStrictEqual({
      documentId: added.status === "added" ? added.documentId : "",
      status: "alreadyAdded",
      title: ADDRESS,
    });

    await expect(add(ADDRESS, "team")).resolves.toMatchObject({ status: "added" });
  });
});

function toPathname(organizationId: string) {
  return getSourceUploadPathname({ fileName: "a.pdf", userId: organizationId });
}

describe("adding an address that couldn't be read", () => {
  it("reads it again", async () => {
    const { organizationId } = await company();

    const add = () =>
      addDocumentAddress({ input: { url: ADDRESS, use: "product" }, organizationId });

    await add();

    await db
      .update(tables.brandDocuments)
      .set({ problem: "blocked", state: "failed" })
      .where(eq(tables.brandDocuments.organizationId, organizationId));

    await expect(add()).resolves.toMatchObject({ status: "alreadyAdded" });

    await expect(
      db.query.brandDocuments.findMany({ where: { organizationId } }),
    ).resolves.toMatchObject([{ state: "owed" }]);
  });
});

describe("two tabs adding one address", () => {
  it("leaves the company with one", async () => {
    const { organizationId } = await company();
    const input = { url: ADDRESS, use: "product" };

    await Promise.all([1, 2].map(() => addDocumentAddress({ input, organizationId })));

    await expect(
      db.$count(tables.brandDocuments, eq(tables.brandDocuments.organizationId, organizationId)),
    ).resolves.toBe(1);
  });
});

describe("a company setting up its academy", () => {
  it("has its files, folders and websites read before it pays, up to a limit no way in gets past", async () => {
    const { organizationId } = await company({ isSubscribed: false, state: "found" });
    const pathnames = Array.from({ length: 4 }, () => toPathname(organizationId));

    keepPrivateBlobsInMemory(
      Object.fromEntries(
        pathnames.map((pathname) => [
          pathname,
          { bytes: new Uint8Array([1]), contentType: "application/pdf" },
        ]),
      ),
    );

    const addFile = (pathname = "") =>
      addDocumentFile({
        input: { fileName: "Care guide.pdf", pathname, use: "product" },
        organizationId,
      });

    const addAddress = (url: string) =>
      addDocumentAddress({ input: { url, use: "product" }, organizationId });

    await expect(addAddress("github.com/halden/docs")).resolves.toMatchObject({ status: "added" });
    await expect(addFile(pathnames[0])).resolves.toMatchObject({ status: "added" });

    await db.insert(tables.brandDocuments).values(
      Array.from({ length: SETUP_LIMITS.sources - 3 }, (_, index) => ({
        // One they took out counts too.
        archivedAt: index === 0 ? new Date() : null,
        organizationId,
        origin: "upload" as const,
        title: "Old.pdf",
      })),
    );

    const bothKept = Promise.withResolvers<[]>();

    vi.mocked(setTtl)
      .mockReturnValueOnce(bothKept.promise)
      .mockImplementationOnce(async () => {
        bothKept.resolve([]);
        return [];
      });

    // One place is left, and two files are sent for it at once.
    const last = await Promise.all([addFile(pathnames[1]), addFile(pathnames[2])]);

    expect(last.map(({ status }) => status).toSorted()).toStrictEqual(["added", "setupFull"]);

    // The one refused doesn't stay in storage.
    expect(del).toHaveBeenCalledOnce();

    await expect(addAddress("help.halden.example")).resolves.toStrictEqual({ status: "setupFull" });

    await expect(
      publishBrandChanges({
        input: {
          fixes: [
            {
              changes: [{ create: { url: "https://help.halden.example" }, model: "BrandDocument" }],
            },
          ],
        },
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    // Live, more of it takes a plan.
    await db
      .update(tables.brandSites)
      .set({ state: "ready" })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await expect(addFile(pathnames[3])).resolves.toStrictEqual({ status: "subscriptionNeeded" });
  });
});

describe("a company that doesn't pay yet", () => {
  it("connects its other websites, a few a day, and nothing else", async () => {
    const { organizationId } = await company({ isSubscribed: false });

    const add = (url: string, use = "product") =>
      addDocumentAddress({ input: { url, use }, organizationId });

    const added = await add("shop.halden.example");
    const documentId = added.status === "added" ? added.documentId : "";

    expect(added).toMatchObject({ status: "added" });
    await expect(add(ADDRESS, "team")).resolves.toStrictEqual({ status: "subscriptionNeeded" });
    await expect(add(ADDRESS, "culture")).resolves.toStrictEqual({ status: "subscriptionNeeded" });

    await Promise.all([1, 2, 3, 4].map(() => claimWebsiteSearch(organizationId)));

    await expect(add("store.halden.example")).resolves.toStrictEqual({ status: "limited" });

    await db
      .update(tables.brandDocuments)
      .set({ state: "ready" })
      .where(eq(tables.brandDocuments.id, documentId));

    await expect(readDocumentAgain({ documentId, organizationId })).resolves.toStrictEqual({
      status: "limited",
    });
  });

  it("asks for one to be read again only so often while it sets up at our cost", async () => {
    const { organizationId } = await company({ isSubscribed: false, state: "draft" });

    const added = await addDocumentAddress({
      input: { url: ADDRESS, use: "culture" },
      organizationId,
    });

    const documentId = added.status === "added" ? added.documentId : "";

    const asked = await Promise.all(
      Array.from({ length: SETUP_LIMITS.rereadsADay + 2 }, () =>
        readDocumentAgain({ documentId, organizationId }),
      ),
    );

    expect(asked.filter(({ status }) => status === "limited")).toHaveLength(2);
  });

  it("gets no more searches from asking for them at once", async () => {
    const { organizationId } = await company({ isSubscribed: false });

    const claimed = await Promise.all(
      Array.from({ length: 6 }, () => claimWebsiteSearch(organizationId)),
    );

    expect(claimed.filter(Boolean)).toHaveLength(3);
  });
});

describe(addDocumentFile, () => {
  beforeEach(() => {
    keepPrivateBlobsInMemory();
  });

  it("takes a file only from the company's own folder", async () => {
    const { organizationId, user } = await company();
    const input = { fileName: "handbook.pdf", use: "team" };
    const own = getSourceUploadPathname({ fileName: input.fileName, userId: organizationId });
    const personal = getSourceUploadPathname({ fileName: input.fileName, userId: user.id });

    await expect(
      addDocumentFile({ input: { ...input, pathname: personal }, organizationId }),
    ).resolves.toStrictEqual({ status: "invalid" });

    const added = await addDocumentFile({ input: { ...input, pathname: own }, organizationId });
    const documentId = added.status === "added" ? added.documentId : "";

    await expect(readingsOwedTo(user.id)).resolves.toStrictEqual([{ input: { documentId } }]);
  });

  it("deletes a waiting file that a newer one takes the place of, never the one in use", async () => {
    const { organizationId } = await company();
    const [inUse, waiting, newest] = [1, 2, 3].map(() => toPathname(organizationId));

    const document = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({ organizationId, origin: "upload", state: "ready", title: "a.pdf", url: inUse })
        .returning(),
    );

    for (const pathname of [waiting, newest]) {
      // oxlint-disable-next-line no-await-in-loop -- The second file is sent after the first.
      await addDocumentFile({
        input: { documentId: document.id, fileName: "b.pdf", pathname, use: "product" },
        organizationId,
      });
    }

    expect(vi.mocked(del).mock.calls.map(([pathname]) => pathname)).toStrictEqual([waiting]);

    await expect(
      db.query.brandDocuments.findFirst({ where: { id: document.id } }),
    ).resolves.toMatchObject({ replacementUrl: newest, url: inUse });
  });

  it("goes on without unread pages only when its own team says so, once", async () => {
    const { organizationId, user } = await company();
    const other = await company();

    const { id: documentId } = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({
          organizationId: other.organizationId,
          origin: "upload",
          pagesRead: [],
          problem: "pagesUnread",
          state: "failed",
          title: "a.pdf",
          unreadPages: [12],
        })
        .returning(),
    );

    await signInAs(user);

    await expect(skipUnreadPages({ documentId, organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await signInAs(other.user);
    const ask = { documentId, organizationId: other.organizationId };

    await expect(skipUnreadPages(ask)).resolves.toStrictEqual({ status: "started" });
    await expect(skipUnreadPages(ask)).resolves.toStrictEqual({ status: "notFound" });

    await expect(readingsOwedTo(other.user.id)).resolves.toStrictEqual([
      { input: { documentId, skipUnread: true } },
    ]);
  });

  it("replaces only a file of its own", async () => {
    const theirs = await company();

    const added = await addDocumentFile({
      input: { fileName: "a.pdf", pathname: toPathname(theirs.organizationId), use: "team" },
      organizationId: theirs.organizationId,
    });

    const documentId = added.status === "added" ? added.documentId : "";
    const { organizationId } = await company();

    await expect(
      addDocumentFile({
        input: {
          documentId,
          fileName: "b.pdf",
          pathname: toPathname(organizationId),
          use: "product",
        },
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe("a company's Docs", () => {
  it("are its team's alone, and only a company that pays changes them", async () => {
    const { organizationId } = await company();

    const added = await addDocumentAddress({
      input: { url: ADDRESS, use: "team" },
      organizationId,
    });

    const documentId = added.status === "added" ? added.documentId : "";

    await expect(listBrandDocuments({ organizationId })).resolves.toMatchObject({
      documents: [{ id: documentId, reading: true, use: "team" }],
      status: "ready",
    });

    const other = await company({ isSubscribed: false });

    await expect(listBrandDocuments({ organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(getBrandDocument({ documentId, organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      getBrandDocument({ documentId, organizationId: other.organizationId }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      readDocumentAgain({ documentId, organizationId: other.organizationId }),
    ).resolves.toStrictEqual({ status: "subscriptionNeeded" });
  });

  it("read a file once, however often it's taken out and put back or asked for", async () => {
    const { organizationId, user } = await company();

    const { id } = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({ organizationId, origin: "upload", title: "Scan.pdf", url: "scan.pdf" })
        .returning(),
    );

    const takeOutAndPutBack = async () => {
      const removed = await publishBrandChanges({
        input: { fixes: [{ changes: [{ archive: true, id, model: "BrandDocument" }] }] },
        organizationId,
      });

      await expect(
        undoBrandChanges({
          input: { batchId: "batchId" in removed ? removed.batchId : "" },
          organizationId,
        }),
      ).resolves.toMatchObject({ status: "published" });
    };

    // Taken out before it was read, so it still has to be.
    await takeOutAndPutBack();

    await expect(readingsOwedTo(user.id)).resolves.toHaveLength(1);

    const runs = [randomUUID(), randomUUID()] as const;

    await expect(startDocumentReading({ documentId: id, runId: runs[0] })).resolves.not.toBeNull();

    await finishDocumentReading({
      documentId: id,
      outcome: { found: 1, gone: [], status: "read" },
      runId: runs[0],
    });

    await expect(startDocumentReading({ documentId: id, runId: runs[1] })).resolves.toBeNull();

    await db.delete(tables.followUps).where(eq(tables.followUps.userId, user.id));
    await takeOutAndPutBack();

    await expect(readingsOwedTo(user.id)).resolves.toStrictEqual([]);
  });

  it("lose a document its team takes out, and an undo has it read again", async () => {
    const { organizationId, user } = await company();

    const added = await addDocumentAddress({
      input: { url: ADDRESS, use: "product" },
      organizationId,
    });

    const id = added.status === "added" ? added.documentId : "";

    const removed = await publishBrandChanges({
      input: { fixes: [{ changes: [{ archive: true, id, model: "BrandDocument" }] }] },
      organizationId,
    });

    await expect(listBrandDocuments({ organizationId })).resolves.toMatchObject({ documents: [] });

    await db.delete(tables.followUps).where(eq(tables.followUps.userId, user.id));

    await undoBrandChanges({
      input: { batchId: "batchId" in removed ? removed.batchId : "" },
      organizationId,
    });

    await expect(listBrandDocuments({ organizationId })).resolves.toMatchObject({
      documents: [{ id }],
    });

    await expect(readingsOwedTo(user.id)).resolves.toHaveLength(1);
  });
});
