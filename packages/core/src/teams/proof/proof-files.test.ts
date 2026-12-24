import { put, setTtl } from "@vercel/blob";
import { readCertificatePhoto } from "@zoonk/ai/tasks/teams/read-certificate-photo";
import { prisma } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { certificateOf, sheetOf } from "../_test-utils/files-of";
import { readMonth, setMoney, startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { systemDb } from "../access/system-db";
import { keepSentFile, storeProofFile } from "./proof-files";
import { readMyCertificatePhoto } from "./read-certificate-photo";

const PNG = Uint8Array.from(Buffer.from("89504e470d0a1a0a00000000", "hex"));

function send(company: string, bytes: Uint8Array) {
  return storeProofFile({ bytes, company, type: "image/png", whose: "company" });
}

describe("the photo of a sheet or a certificate", () => {
  let world: TeamsWorld;

  beforeEach(async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
    await setMoney();
    world = await makeTeamsWorld();
  });

  const company = () => world.address;

  it("is kept by whoever leads in the company's folder, for a day, and is what it says it is", async () => {
    const stored = await world.as("leo", () => send(company(), PNG));

    expect(stored).toMatchObject({ status: "ready" });
    expect(put).toHaveBeenCalledOnce();

    expect(vi.mocked(put).mock.calls[0]?.[0]).toMatch(
      new RegExp(`^teams/${world.organizationId}/[\\w-]+\\.png$`, "u"),
    );

    await expect(
      world.as("leo", () => send(company(), new TextEncoder().encode("<script>"))),
    ).resolves.toStrictEqual({ reason: "wrongType", status: "refused" });

    await expect(world.as("nina", () => send(company(), PNG))).resolves.toMatchObject({
      status: "forbidden",
    });

    expect(put).toHaveBeenCalledOnce();
  });

  it("is kept for good only where that person may put one", async () => {
    const { nina, noah } = world.people;
    const { organizationId } = world;
    const mine = certificateOf({ organizationId, personId: nina.id });

    const keep = (url: string, whose: "company" | "person") =>
      world.as("nina", () => keepSentFile({ company: company(), url, whose }));

    await expect(keep(mine, "person")).resolves.toBe(true);

    const others = await Promise.all([
      keep(certificateOf({ organizationId, personId: noah.id }), "person"),
      keep(sheetOf(organizationId), "company"),
      keep(sheetOf(organizationId), "person"),
    ]);

    expect(others).toStrictEqual([false, false, false]);
    expect(setTtl).toHaveBeenCalledOnce();
  });

  it("is read on the company's bill, never somebody else's, and not at all without a plan", async () => {
    const { nina, noah } = world.people;
    const { organizationId } = world;

    const read = (personId: string) =>
      world.as("nina", () =>
        readMyCertificatePhoto({
          company: company(),
          url: certificateOf({ organizationId, personId }),
        }),
      );

    await expect(read(noah.id)).resolves.toStrictEqual({ status: "notFound" });

    await systemDb(prisma, organizationId).teamsCompany.updateMany({
      data: { helpOn: false },
      where: {},
    });

    await expect(read(nina.id)).resolves.toStrictEqual({ reason: "off", status: "refused" });
    expect(readCertificatePhoto).not.toHaveBeenCalled();
  });

  it("that can’t be opened costs the company nothing, and sets nothing aside", async () => {
    const paying = await makeTeamsWorld({ isPaid: false });
    await startPaying(paying);
    const { address, organizationId } = paying;
    const url = certificateOf({ organizationId, personId: paying.people.nina.id });

    await expect(
      paying.as("nina", () => readMyCertificatePhoto({ company: address, url })),
    ).resolves.toStrictEqual({ reason: "notRead", status: "refused" });

    await expect(readMonth(organizationId)).resolves.toMatchObject({
      reservedMicros: 0n,
      settledMicros: 0n,
    });
  });
});
