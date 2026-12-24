import { del } from "@vercel/blob";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { subscribe } from "../../_test-utils/company-world";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { claimWebsiteSearch } from "../websites/website-searches";
import { addDocumentAddress, addDocumentFile } from "./add-brand-document";
import {
  getBrandDocument,
  listBrandDocuments,
  readDocumentAgain,
  skipUnreadPages,
} from "./list-brand-documents";

async function company({ isSubscribed = true }: { isSubscribed?: boolean } = {}) {
  const world = await brandSiteFixture();
  const organizationId = world.organization.id;

  if (isSubscribed) {
    await subscribe(organizationId);
  }

  const { user } = await brandMemberFixture({ organizationId, role: "member" });
  await signInAs(user);
  return { organizationId, user };
}

function readingsOwedTo(userId: string) {
  return prisma.followUp.findMany({
    select: { input: true },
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
      prisma.brandDocument.findUnique({ where: { id: documentId } }),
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

describe("two tabs adding one address", () => {
  it("leaves the company with one", async () => {
    const { organizationId } = await company();
    const input = { url: ADDRESS, use: "product" };

    await Promise.all([1, 2].map(() => addDocumentAddress({ input, organizationId })));

    await expect(prisma.brandDocument.count({ where: { organizationId } })).resolves.toBe(1);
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

    await prisma.brandDocument.update({ data: { state: "ready" }, where: { id: documentId } });

    await expect(readDocumentAgain({ documentId, organizationId })).resolves.toStrictEqual({
      status: "limited",
    });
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

    const document = await prisma.brandDocument.create({
      data: { organizationId, origin: "upload", state: "ready", title: "a.pdf", url: inUse },
    });

    for (const pathname of [waiting, newest]) {
      // oxlint-disable-next-line no-await-in-loop -- The second file is sent after the first.
      await addDocumentFile({
        input: { documentId: document.id, fileName: "b.pdf", pathname, use: "product" },
        organizationId,
      });
    }

    expect(vi.mocked(del).mock.calls.map(([pathname]) => pathname)).toStrictEqual([waiting]);

    await expect(
      prisma.brandDocument.findUnique({ where: { id: document.id } }),
    ).resolves.toMatchObject({ replacementUrl: newest, url: inUse });
  });

  it("goes on without unread pages only when its own team says so, once", async () => {
    const { organizationId, user } = await company();
    const other = await company();

    const { id: documentId } = await prisma.brandDocument.create({
      data: {
        organizationId: other.organizationId,
        origin: "upload",
        pagesRead: [],
        problem: "pagesUnread",
        state: "failed",
        title: "a.pdf",
        unreadPages: [12],
      },
    });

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

    await prisma.followUp.deleteMany({ where: { userId: user.id } });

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
