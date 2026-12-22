import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { beforeEach, describe, expect, it } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { subscribe } from "../../_test-utils/company-world";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { addDocumentAddress, addDocumentFile, createDocumentUpload } from "./add-brand-document";
import { getBrandDocument, listBrandDocuments, readDocumentAgain } from "./list-brand-documents";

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
    await expect(add(ADDRESS)).resolves.toMatchObject({ status: "added" });
    await expect(add(ADDRESS)).resolves.toStrictEqual({ status: "alreadyAdded", title: ADDRESS });
    await expect(add(ADDRESS, "team")).resolves.toMatchObject({ status: "added" });
  });
});

function toPathname(organizationId: string) {
  return getSourceUploadPathname({ fileName: "a.pdf", userId: organizationId });
}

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

    await expect(
      createDocumentUpload({ organizationId, pathname: personal }),
    ).resolves.toStrictEqual({ status: "invalid" });

    const added = await addDocumentFile({ input: { ...input, pathname: own }, organizationId });
    const documentId = added.status === "added" ? added.documentId : "";

    await expect(readingsOwedTo(user.id)).resolves.toStrictEqual([{ input: { documentId } }]);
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
