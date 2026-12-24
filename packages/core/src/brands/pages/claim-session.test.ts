import { found, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { beginBrandClaim } from "./claim";

vi.unmock("../../users/get-session");

const account = vi.hoisted(() => vi.fn());
vi.mock("@zoonk/auth", () => ({ auth: { api: { getSession: account } } }));

type User = Awaited<ReturnType<typeof userFixture>>;

async function signIn(user: User, impersonatedBy: string | null = null) {
  const session = await prisma.orm.public.Session.create({
    expiresAt: new Date(Date.now() + MS_PER_DAY),
    impersonatedBy,
    token: crypto.randomUUID(),
    userId: user.id,
  });

  account.mockResolvedValue({ session, user });
}

async function claimFrom(host: string, company: { id: string; slug: string }) {
  vi.mocked(headers).mockResolvedValue(new Headers({ host }));

  const { status } = await beginBrandClaim({
    method: "dns",
    organizationId: company.id,
    slug: company.slug,
  });

  return status;
}

describe("Who may claim a company's page", () => {
  it("takes a signed-in person on zoonk.com or that company's site, who needn't share anything with it first", async () => {
    const [{ organization }, other, person] = await Promise.all([
      brandSiteFixture(),
      brandSiteFixture(),
      userFixture(),
    ]);

    await prisma.orm.public.Subscription.create({
      plan: "brand",
      referenceId: organization.id,
      status: "active",
    });

    await signIn(person);

    await expect(claimFrom("www.zoonk.com", organization)).resolves.toBe("proof");
    await expect(claimFrom(`${organization.slug}.zoonk.app`, organization)).resolves.toBe("proof");

    await expect(claimFrom(`${other.organization.slug}.zoonk.app`, organization)).resolves.toBe(
      "refused",
    );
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
      found(prisma.orm.public.User.where({ id: guest.id }).updateAll({ isAnonymous: true })),
      found(prisma.orm.public.User.where({ id: banned.id }).updateAll({ banned: true })),
    ]);

    await signIn(guest);

    await expect(claimFrom("www.zoonk.com", organization)).resolves.toBe("refused");

    await signIn(banned);

    await expect(claimFrom("www.zoonk.com", organization)).resolves.toBe("refused");

    await signIn(person, staff.id);

    await expect(claimFrom("www.zoonk.com", organization)).resolves.toBe("refused");

    await signIn(person);
    await prisma.orm.public.Session.where({ userId: person.id }).deleteAndCount();

    await expect(claimFrom("www.zoonk.com", organization)).resolves.toBe("refused");
  });
});
