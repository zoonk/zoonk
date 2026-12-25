import { randomUUID } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { db, foundRow, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { listOwnWebsites } from "./own-websites";
import { beginWebsiteProof, finishWebsiteProof } from "./prove-website";

vi.mock("node:dns/promises", () => ({ resolveTxt: vi.fn() }));

/** A company that added a website on another domain, and `role` on its team signed in. */
async function setup({
  domain = `velocino${randomUUID().replaceAll("-", "")}.com`,
  role = "admin",
}: { domain?: string; role?: "admin" | "member" } = {}) {
  const { organization } = await brandSiteFixture();
  const organizationId = organization.id;

  const website = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({
        organizationId,
        origin: "site",
        state: "ready",
        title: domain,
        url: `https://shop.${domain}`,
      })
      .returning(),
  );

  const { user } = await brandMemberFixture({ organizationId, role });
  await signInAs(user);
  return { documentId: website.id, domain, organizationId, user };
}

type World = Awaited<ReturnType<typeof setup>>;

function lastCode() {
  return vi.mocked(sendEmail).mock.calls.at(-1)?.[0].subject.match(/\d{8}/u)?.[0] ?? "";
}

function byEmail({ documentId, domain, organizationId }: World) {
  return { documentId, email: `ana@${domain}`, method: "email" as const, organizationId };
}

async function proveByEmail(world: World) {
  const input = byEmail(world);
  const begun = await beginWebsiteProof(input);
  const id = begun.status === "sent" ? begun.id : "";
  return { answer: await finishWebsiteProof({ ...input, id, token: lastCode() }), begun };
}

async function proveByDns({ documentId, organizationId }: World) {
  const input = { documentId, method: "dns" as const, organizationId };
  const begun = await beginWebsiteProof(input);

  if (begun.status !== "proof") {
    throw new Error(begun.status);
  }

  vi.mocked(resolveTxt).mockResolvedValue([[begun.record.value]]);
  return finishWebsiteProof({ ...input, id: begun.id, token: begun.token });
}

async function owns({ documentId, organizationId }: World) {
  const { websites } = await listOwnWebsites(organizationId);
  return websites.some((website) => website.id === documentId);
}

describe("showing another website is the company's", () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
  });

  it("takes a code sent to an address there, and reads the website again at once", async () => {
    const world = await setup();

    await expect(owns(world)).resolves.toBe(false);
    await expect(proveByEmail(world)).resolves.toMatchObject({ answer: { status: "proved" } });
    await expect(owns(world)).resolves.toBe(true);

    await expect(
      db.query.followUps.findMany({
        columns: { input: true },
        where: { kind: "readBrandDocument", userId: world.user.id },
      }),
    ).resolves.toStrictEqual([{ input: { documentId: world.documentId } }]);
  });

  it("takes no address elsewhere, no wrong code and no code of another website's", async () => {
    const world = await setup();
    const input = byEmail(world);

    await expect(
      beginWebsiteProof({ ...input, email: "ana@halden.example" }),
    ).resolves.toStrictEqual({ status: "address" });

    const begun = await beginWebsiteProof(input);
    const id = begun.status === "sent" ? begun.id : "";
    const token = lastCode();

    const other = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({
          organizationId: world.organizationId,
          origin: "site",
          title: "other",
          url: `https://other.${world.domain}`,
        })
        .returning(),
    );

    await expect(
      finishWebsiteProof({ ...input, documentId: other.id, id, token }),
    ).resolves.not.toMatchObject({ status: "proved" });

    await expect(finishWebsiteProof({ ...input, id, token: "00000000" })).resolves.toMatchObject({
      status: "refused",
    });

    await expect(finishWebsiteProof({ ...input, id, token })).resolves.toMatchObject({
      status: "expired",
    });

    await expect(owns(world)).resolves.toBe(false);
  });

  it("is for an owner or an admin, of that company", async () => {
    const world = await setup({ role: "member" });

    await expect(beginWebsiteProof(byEmail(world))).resolves.toStrictEqual({ status: "forbidden" });

    const other = await setup();

    await expect(
      beginWebsiteProof({ ...byEmail(world), organizationId: other.organizationId }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("takes more than a mailbox once another company showed the domain is its own", async () => {
    const first = await setup();
    await proveByEmail(first);
    const { domain } = first;
    const second = await setup({ domain });

    await expect(proveByDns(second)).resolves.toStrictEqual({ status: "proved" });
    await expect(owns(first)).resolves.toBe(false);
    await expect(owns(second)).resolves.toBe(true);

    const third = await setup({ domain });

    await expect(beginWebsiteProof(byEmail(third))).resolves.toStrictEqual({ status: "hasOwner" });
    await expect(owns(second)).resolves.toBe(true);
  });

  it("mails a domain only so many codes, however many companies ask", async () => {
    const first = await setup();
    const { domain } = first;
    const asked = [await beginWebsiteProof(byEmail(first))];

    for (const _ of [1, 2, 3, 4, 5]) {
      // oxlint-disable-next-line no-await-in-loop -- Each company signs in and asks in turn.
      asked.push(await beginWebsiteProof(byEmail(await setup({ domain }))));
    }

    expect(asked.at(-1)).toStrictEqual({ status: "mailLimited" });
  });
});
