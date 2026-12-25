import { db, foundRow, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { keepPrivateBlobsInMemory } from "../_test-utils/blob-uploads";
import { mockAdminSession } from "../_test-utils/mock-session";
import { changeContractFacts } from "./change-contract";
import { readContractFileForStaff, storeContractFile } from "./contract-file";

const PDF = new File(["%PDF-1.7 signed"], "contrato 014 é.pdf", { type: "application/pdf" });

async function signedInStaff() {
  const staff = await userFixture({ role: "admin" });
  mockAdminSession(staff.id);
}

describe("a contract's signed file", () => {
  it("comes back as it was sent, and only a file of ours can be kept", async () => {
    keepPrivateBlobsInMemory();
    await signedInStaff();
    const { id: organizationId } = await organizationFixture({ kind: "school" });

    const { id: contractId } = foundRow(
      await db
        .insert(tables.organizationContracts)
        .values({ organizationId, product: "schools" })
        .returning(),
    );

    const stored = await storeContractFile(PDF);
    const file = "fileUrl" in stored ? stored : { fileName: null, fileUrl: null };
    const { fileName, fileUrl } = file;

    await expect(
      changeContractFacts({ contractId, sent: { fileName, fileUrl } }),
    ).resolves.toStrictEqual({ status: "done" });

    const read = await readContractFileForStaff(contractId);

    expect(read).toMatchObject({ contentType: "application/pdf", fileName: PDF.name });
    expect(new TextDecoder().decode(read?.bytes)).toBe("%PDF-1.7 signed");

    await expect(
      changeContractFacts({ contractId, sent: { fileUrl: `sources/${organizationId}/a.pdf` } }),
    ).resolves.toStrictEqual({ status: "invalid" });

    const learner = await userFixture();
    mockAdminSession(learner.id);

    await expect(readContractFileForStaff(contractId)).resolves.toBeNull();
  });

  it("refuses a page, and anybody who isn't staff", async () => {
    keepPrivateBlobsInMemory();
    await signedInStaff();

    await expect(
      storeContractFile(new File(["<script>"], "contract.html", { type: "text/html" })),
    ).resolves.toStrictEqual({ status: "wrongKind" });

    const learner = await userFixture();
    mockAdminSession(learner.id);

    await expect(storeContractFile(PDF)).resolves.toStrictEqual({ status: "forbidden" });
  });
});
