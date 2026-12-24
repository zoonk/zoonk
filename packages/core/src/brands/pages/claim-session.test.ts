import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { getLearnerSession } from "../../users/get-session";
import { beginBrandClaim } from "./claim";

vi.unmock("../../users/get-session");

const account = vi.hoisted(() => vi.fn());
vi.mock("@zoonk/auth", () => ({ auth: { api: { getSession: account } } }));

type User = Awaited<ReturnType<typeof userFixture>>;

async function signIn(user: User, impersonatedBy: string | null = null) {
  const session = await prisma.session.create({
    data: {
      expiresAt: new Date(Date.now() + MS_PER_DAY),
      impersonatedBy,
      token: crypto.randomUUID(),
      userId: user.id,
    },
  });

  account.mockResolvedValue({ session, user });
}

async function claimFrom(host: string, company: { id: string }) {
  vi.mocked(headers).mockResolvedValue(new Headers({ host }));

  const { status } = await beginBrandClaim({ method: "dns", organizationId: company.id });
  return status;
}

describe("Who may claim a company's page", () => {
  it("takes a signed-in person on zoonk.com or that company's site, who needn't share anything with it first", async () => {
    const [{ organization }, other, person] = await Promise.all([
      brandSiteFixture(),
      brandSiteFixture(),
      userFixture(),
    ]);

    await prisma.subscription.create({
      data: { plan: "brand", referenceId: organization.id, status: "active" },
    });

    await signIn(person);

    await expect(claimFrom("www.zoonk.com", organization)).resolves.toBe("proof");
    await expect(claimFrom(`${organization.slug}.zoonk.app`, organization)).resolves.toBe("proof");

    await expect(claimFrom(`${other.organization.slug}.zoonk.app`, organization)).resolves.toBe(
      "refused",
    );
  });

  it("lets whoever runs the website prove it at an address that isn't live, and mails nobody from there", async () => {
    const [{ organization }, person] = await Promise.all([
      brandSiteFixture({ site: { state: "draft" } }),
      userFixture(),
    ]);

    const host = `${organization.slug}.zoonk.app`;
    await signIn(person);

    // Nothing else there knows them, since they aren't on the team.
    vi.mocked(headers).mockResolvedValue(new Headers({ host }));

    await expect(getLearnerSession()).resolves.toBeNull();
    await expect(claimFrom(host, organization)).resolves.toBe("proof");

    account.mockResolvedValue(null);

    await expect(
      beginBrandClaim({
        email: `ana@${organization.domain}`,
        method: "email",
        organizationId: organization.id,
      }),
    ).resolves.toStrictEqual({ status: "hasOwner" });
  });

  it("refuses a guest, a banned account, staff acting as someone and an ended session", async () => {
    const [{ organization }, guest, banned, person, staff] = await Promise.all([
      brandSiteFixture(),
      userFixture(),
      userFixture(),
      userFixture(),
      userFixture({ role: "admin" }),
    ]);

    await Promise.all([
      prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } }),
      prisma.user.update({ data: { banned: true }, where: { id: banned.id } }),
    ]);

    await signIn(guest);

    await expect(claimFrom("www.zoonk.com", organization)).resolves.toBe("refused");

    await signIn(banned);

    await expect(claimFrom("www.zoonk.com", organization)).resolves.toBe("refused");

    await signIn(person, staff.id);

    await expect(claimFrom("www.zoonk.com", organization)).resolves.toBe("refused");

    await signIn(person);
    await prisma.session.deleteMany({ where: { userId: person.id } });

    await expect(claimFrom("www.zoonk.com", organization)).resolves.toBe("refused");
  });
});
