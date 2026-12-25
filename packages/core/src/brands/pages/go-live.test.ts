import { randomUUID } from "node:crypto";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { academyCourseFixture } from "../problems/_test-utils/academy-course";
import { getSite } from "../sites/get-site";
import { proveWebsite, typedPage } from "./_test-utils/page-claims";
import { checkName, companyAddress, suggestAddress } from "./address";
import { goLive } from "./go-live";
import { nameBrandPage } from "./name-page";
import { findPrivatePage } from "./preview";
import { requestBrandPage } from "./request-page";

vi.mock("node:dns/promises", () => ({ resolveTxt: vi.fn() }));

const judge = vi.hoisted(() =>
  vi.fn<(input: { address: string }) => Promise<{ data: { verdict: string } }>>(),
);

vi.mock("@zoonk/ai/tasks/brands/check-brand-address", () => ({ checkBrandAddress: judge }));

/** Someone's website, typed after another page took a name like it, with its academy written. */
async function typedWebsite(website: string) {
  const page = await requestBrandPage({ locale: "en", website });

  if (page.status !== "accepted" || !page.job || !page.previewKey) {
    throw new Error("Missing page");
  }

  const { organizationId } = page.job;

  await db
    .update(tables.brandSites)
    .set({ state: "ready" })
    .where(eq(tables.brandSites.organizationId, organizationId));

  return { address: page.slug, organizationId, previewKey: page.previewKey };
}

/** Its owner proved the website, so its academy waits for them to go live. */
async function claimedPage(page: { organizationId: string }) {
  const { organizationId } = page;
  const [owner, product] = await Promise.all([userFixture(), productFixture({ organizationId })]);
  await academyCourseFixture({ organizationId, productId: product.id });

  await expect(proveWebsite(page, owner)).resolves.toStrictEqual({ status: "claimed" });

  return owner;
}

describe(goLive, () => {
  beforeEach(() => {
    vi.mocked(sendEmail).mockResolvedValue({ data: new Response(), error: null });
    judge.mockReset().mockResolvedValue({ data: { verdict: "fits" } });
  });

  it("opens an academy to everyone at the address its owner picked, once", async () => {
    const page = await typedPage();
    const { organizationId, slug } = page;
    const owner = await claimedPage(page);

    await expect(getSite(`${page.address}.zoonk.app`)).resolves.toBeNull();

    const [teammate, stranger] = await Promise.all([
      brandMemberFixture({ organizationId, role: "admin" }),
      userFixture(),
    ]);

    await signInAs(stranger);

    await expect(goLive({ organizationId, slug })).resolves.toStrictEqual({ status: "refused" });

    await signInAs(teammate.user);

    await expect(goLive({ organizationId, slug })).resolves.toStrictEqual({ status: "refused" });

    // One the company wrote itself stays out of zoonk.com's catalog until then.
    const { course } = await companyCourseFixture({ organizationId });

    await db
      .update(tables.courses)
      .set({ isPublished: false, model: COMPANY_WRITER })
      .where(eq(tables.courses.id, course.id));

    await signInAs(owner);
    const pressed = await Promise.all([1, 2].map(() => goLive({ organizationId, slug })));

    await expect(
      db.query.courses.findFirst({ where: { id: course.id } }).then(foundRow),
    ).resolves.toMatchObject({ isPublished: true });

    expect(pressed.map(({ status }) => status).toSorted()).toStrictEqual(["changed", "live"]);

    await expect(getSite(`${slug}.zoonk.app`)).resolves.toMatchObject({
      claimed: true,
      organizationId,
      state: "ready",
    });
  });

  it("shows nothing before there's a course to open", async () => {
    const page = await typedPage();
    const { organizationId, slug } = page;
    await claimedPage(page);

    await db
      .update(tables.academyCourses)
      .set({ hiddenAt: new Date() })
      .where(matching.academyCourses({ course: { organizationId } }));

    await expect(goLive({ organizationId, slug })).resolves.toStrictEqual({ status: "changed" });
    await expect(getSite(`${page.address}.zoonk.app`)).resolves.toBeNull();
  });

  it("gives a page the address its company picks, and never one that reads as someone else's", async () => {
    const page = await typedPage({ name: "get" });
    const { organizationId } = page;
    await claimedPage(page);

    const short = page.slug.replace("get", "");
    const picked = `better-days-${short}`;

    judge.mockImplementation(({ address }) =>
      Promise.resolve({ data: { verdict: address.startsWith("chase") ? "someoneElse" : "fits" } }),
    );

    for (const [slug, status] of [
      [`chase-${short}`, "taken"],
      ["admin", "reserved"],
      ["learn", "reserved"],
      ["1earn", "reserved"],
      ["log-in", "reserved"],
      ["password", "reserved"],
      [`zo0nk-${short}`, "reserved"],
      ["ab", "reserved"],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- Each name is asked for by the same person.
      await expect(goLive({ organizationId, slug })).resolves.toStrictEqual({ status });
    }

    await expect(goLive({ organizationId, slug: picked })).resolves.toStrictEqual({
      slug: picked,
      status: "live",
    });

    // Its own website's name, taken by nobody, is still what it could have had without asking.
    await expect(
      checkName({ domain: page.domain, organizationId, slug: page.slug, tx: db }),
    ).resolves.toBe("available");

    const name = (approval?: PasskeyAssertion) =>
      nameBrandPage({ approval, organizationId, slug: `famous${short}` });

    await expect(name()).resolves.toStrictEqual({ status: "forbidden" });

    const { key } = await signInStaffWithPasskey();

    await expect(withApproval(key, name)).resolves.toStrictEqual({ status: "named" });

    await expect(getSite(`${picked}.zoonk.app`)).resolves.toMatchObject({
      organizationId,
      slug: `famous${short}`,
    });
  });

  it("gives a short name to whoever goes live with it first, never to a page someone only typed", async () => {
    const page = await typedPage();
    const { organizationId, slug } = page;
    const typed = await typedWebsite(`${slug}.org`);

    expect(typed.address).toBe(`${slug}-org`);

    await claimedPage(page);

    await expect(goLive({ organizationId, slug })).resolves.toStrictEqual({ slug, status: "live" });

    // The link we sent opens the page at the address it has now.
    await expect(findPrivatePage(page.previewKey)).resolves.toBe(`https://${slug}.zoonk.app/`);

    await claimedPage(typed);

    await expect(goLive({ organizationId: typed.organizationId, slug })).resolves.toStrictEqual({
      status: "taken",
    });

    await expect(
      suggestAddress({
        domain: `${slug}.org`,
        organizationId: typed.organizationId,
        slug: typed.address,
      }),
    ).resolves.toBe(typed.address);
  });

  it("moves a page someone only typed out of the way of the company whose name it looks like", async () => {
    const name = `elm${randomUUID().replaceAll("-", "")}`;
    // "ac.me", typed by anyone, against acme.com's own name.
    const typed = await typedWebsite(`${name}.ai`);
    const company = await typedPage({ name: `${name}ai`, rest: "" });
    const { organizationId, slug } = company;
    await claimedPage(company);

    await expect(goLive({ organizationId, slug })).resolves.toStrictEqual({ slug, status: "live" });

    const link = await findPrivatePage(typed.previewKey);

    expect(link).toContain(`https://${typed.address}-`);
    expect(link).toContain(`/open/${typed.previewKey}`);
  });

  it("keeps the address of a page we sent to a company from whoever proves a website spelled like it", async () => {
    const sent = await typedPage();

    await db
      .update(tables.brandSites)
      .set({ prospectedAt: new Date() })
      .where(eq(tables.brandSites.organizationId, sent.organizationId));

    const typed = await typedWebsite(`${sent.address}.net`);
    const { address, organizationId } = typed;
    await claimedPage(typed);

    await expect(goLive({ organizationId, slug: sent.address })).resolves.toStrictEqual({
      status: "taken",
    });

    await expect(goLive({ organizationId, slug: address })).resolves.toStrictEqual({
      slug: address,
      status: "live",
    });
  });

  it("keeps a company's name from a free address under a hosting service", async () => {
    const page = await typedPage();
    const domain = `${page.slug}.pages.dev`;
    const typed = await typedWebsite(domain);
    const { address, organizationId } = typed;

    expect(address).toBe(`${page.slug}-pages-dev`);

    await claimedPage(typed);

    // Asked for, it's judged like any name its website doesn't spell.
    judge.mockResolvedValue({ data: { verdict: "someoneElse" } });

    await expect(goLive({ organizationId, slug: page.slug })).resolves.toStrictEqual({
      status: "taken",
    });

    await expect(suggestAddress({ domain, organizationId, slug: address })).resolves.toBe(address);

    // A host the public list doesn't know is read as the host's own site, which no customer proves.
    expect(companyAddress(`${page.slug}.wordpress.com`)?.domain).toBe("wordpress.com");
  });
});
