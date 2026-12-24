import { randomUUID } from "node:crypto";
import { getAddressWhere, prisma } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  approveOnZoonk,
  brandMemberFixture,
  openBrandAction,
  signBrandAction,
  signInAs,
  signInWithPasskey,
} from "../../_test-utils/brand-member";
import { companyWorld } from "../../_test-utils/company-world";
import { approveBrandAction } from "../approvals/brand-action-approval";
import { requestBrandAction } from "../approvals/request-brand-action";
import { getBrandProfile } from "../directory/get-brand-profile";
import { getSite } from "../sites/get-site";
import { checkPickedAddress } from "./check-picked-address";

const judge = vi.hoisted(() =>
  vi.fn<(input: { others: string[] }) => Promise<{ data: { verdict: string } }>>(),
);

vi.mock("@zoonk/ai/tasks/brands/check-brand-address", () => ({ checkBrandAddress: judge }));

/** A subscribed company with a website of its own, and a way for its owner to ask for an address. */
async function company() {
  const { organizationId, owner } = await companyWorld();
  const domain = `co${randomUUID().replaceAll("-", "")}.com`;

  const { name, slug } = await prisma.organization.update({
    data: { domain },
    where: { id: organizationId },
  });

  const pick = (picked: string) =>
    checkPickedAddress({ owner: { domain, name, organizationId }, slug: picked });

  const action = (picked: string) => ({
    action: { input: { slug: picked }, kind: "changeAddress" as const },
    organizationId,
  });

  const move = async (picked: string) => {
    await expect(pick(picked)).resolves.toBe("available");

    return approveOnZoonk({ ...action(picked), owner });
  };

  return { action, domain, move, organizationId, owner, pick, slug };
}

function newName(word = "days") {
  return `${word}-${randomUUID().slice(0, 13)}`;
}

function findAt(slug: string) {
  return prisma.organization.findMany({ select: { id: true }, where: getAddressWhere(slug) });
}

describe("Changing a page's address", () => {
  beforeEach(() => {
    judge.mockReset().mockResolvedValue({ data: { verdict: "fits" } });
  });

  it("moves the page once its owner approves, and keeps every link to the old address", async () => {
    const own = await company();
    const next = newName();

    await expect(own.move(next)).resolves.toMatchObject({
      returnTo: `https://${next}.zoonk.app/login?next=%2Fdashboard%2Fsettings%2Fdomain`,
      status: "done",
    });

    const { organizationId, slug } = own;

    await expect(getSite(`${slug}.zoonk.app`)).resolves.toMatchObject({
      canonicalHost: `${next}.zoonk.app`,
      organizationId,
      slug: next,
    });

    await expect(getSite(`${next}.zoonk.app`)).resolves.toMatchObject({ organizationId });

    await expect(getBrandProfile({ brandSlug: slug, language: "en" })).resolves.toMatchObject({
      id: organizationId,
      slug: next,
    });
  });

  it("goes back and forth between its own addresses, and nobody else gets either", async () => {
    const [own, rival] = await Promise.all([company(), company()]);
    const next = newName();
    await own.move(next);

    await expect(rival.pick(own.slug)).resolves.toBe("taken");
    await expect(rival.pick(own.slug.replaceAll("o", "0"))).resolves.toBe("taken");

    judge.mockClear();
    await own.move(own.slug);

    expect(judge).not.toHaveBeenCalled();

    await expect(rival.pick(next)).resolves.toBe("taken");

    await own.move(next);

    await expect(findAt(own.slug)).resolves.toStrictEqual([{ id: own.organizationId }]);
    await expect(findAt(next)).resolves.toStrictEqual([{ id: own.organizationId }]);
  });

  it("gives a name two companies approve at once to one of them", async () => {
    const [one, two] = await Promise.all([company(), company()]);
    const wanted = newName();
    const requests = [];

    for (const { action, organizationId, owner, pick } of [one, two]) {
      // oxlint-disable no-await-in-loop -- The mocked request is one person's at a time.
      await pick(wanted);
      const key = await signInWithPasskey(owner);
      const requestId = await openBrandAction(action(wanted));
      requests.push({ organizationId, owner, signed: await signBrandAction({ key, requestId }) });
      // oxlint-enable no-await-in-loop
    }

    const answers = [];

    for (const { owner, signed } of requests) {
      // oxlint-disable-next-line no-await-in-loop -- As above.
      await signInAs(owner);
      answers.push(approveBrandAction(signed));
      // oxlint-disable-next-line no-await-in-loop -- Each reads who's signed in before the next is.
      await new Promise((resolve) => {
        setTimeout(resolve, 20);
      });
    }

    const settled = await Promise.all(answers);
    const statuses = settled.map(({ status }) => status);

    expect(statuses.toSorted()).toStrictEqual(["done", "refused"]);
    await expect(findAt(wanted)).resolves.toHaveLength(1);
  });

  it("moves a page once when its owner approves two addresses at the same time", async () => {
    const own = await company();
    const names = [newName("one"), newName("two")];
    const key = await signInWithPasskey(own.owner);
    const signed = [];

    for (const name of names) {
      // oxlint-disable-next-line no-await-in-loop -- One person asks and signs one after another.
      await own.pick(name);
      // oxlint-disable-next-line no-await-in-loop -- As above.
      const requestId = await openBrandAction(own.action(name));
      // oxlint-disable-next-line no-await-in-loop -- As above.
      signed.push(await signBrandAction({ key, requestId }));
    }

    const answers = await Promise.all(signed.map((approval) => approveBrandAction(approval)));

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual(["done", "refused"]);

    await expect(
      prisma.brandPastAddress.findMany({ where: { organizationId: own.organizationId } }),
    ).resolves.toMatchObject([{ slug: own.slug }]);
  });

  it("opens no approval for a name nobody judged, and none for an admin", async () => {
    const { action, organizationId, owner, pick } = await company();
    const next = newName();
    await signInAs(owner);

    await expect(requestBrandAction(action(next))).resolves.toStrictEqual({
      problem: "gone",
      status: "refused",
    });

    judge.mockResolvedValue({ data: { verdict: "someoneElse" } });

    await expect(pick(next)).resolves.toBe("taken");

    // The verdict stands, however the same name is asked for.
    judge.mockResolvedValue({ data: { verdict: "fits" } });

    await expect(pick(next)).resolves.toBe("taken");

    await expect(requestBrandAction(action(next))).resolves.toStrictEqual({
      problem: "addressTaken",
      status: "refused",
    });

    const { user: admin } = await brandMemberFixture({ organizationId, role: "admin" });
    await signInAs(admin);

    await expect(requestBrandAction(action(next))).resolves.toStrictEqual({ status: "forbidden" });
  });

  it("takes only the exact name in its website's address without asking whose it is", async () => {
    const { organizationId } = await company();
    const id = randomUUID().slice(0, 8);
    const word = `bank${id}`;
    const judged = { data: { verdict: "someoneElse" } };
    judge.mockResolvedValue(judged);

    // Whoever runs these could name their company Bank, and the bank's page may come later.
    const statuses = await Promise.all(
      [`get${word}.com`, `ba-nk${id}.com`, `${word}.pages.dev`].map((domain) =>
        checkPickedAddress({ owner: { domain, name: word, organizationId }, slug: word }),
      ),
    );

    expect(statuses).toStrictEqual(["taken", "taken", "taken"]);

    await expect(
      checkPickedAddress({
        owner: { domain: `${word}.com`, name: "Anything", organizationId },
        slug: word,
      }),
    ).resolves.toBe("available");
  });

  it("holds five addresses for a page and no more", async () => {
    const own = await company();

    for (const word of ["two", "three", "four", "five"]) {
      // oxlint-disable-next-line no-await-in-loop -- Each move starts from the one before.
      await own.move(newName(word));
    }

    await expect(own.pick(newName("six"))).resolves.toBe("full");

    // Its website's name is always its own, and so is one it had.
    await expect(own.pick(own.domain.replace(".com", ""))).resolves.toBe("available");
    await expect(own.pick(own.slug)).resolves.toBe("available");
  });

  it("tells the judge which company here a name holds", async () => {
    const [own, other] = await Promise.all([company(), company()]);
    const known = newName("cedar").replaceAll("-", "");
    await other.move(known);
    await own.pick(`${known}-help`);

    expect(judge.mock.lastCall?.[0]).toMatchObject({
      others: [expect.stringContaining(other.domain)],
    });
  });
});
