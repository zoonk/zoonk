import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { getOTPForEmail } from "@zoonk/e2e/fixtures/login-codes";
import { type E2EUser } from "@zoonk/e2e/fixtures/users";
import { addAuthenticator } from "@zoonk/e2e/passkeys";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { expect, test } from "./fixtures";

async function company(owner: E2EUser) {
  const site = await brandSiteFixture({ name: "Papertrail Ledger" });
  const organizationId = site.organization.id;

  const page = foundRow(
    await db
      .update(tables.brandPages)
      .set({ line: "Invoices for people who work for themselves." })
      .where(eq(tables.brandPages.id, site.page.id))
      .returning(),
  );

  await Promise.all([
    db.insert(tables.members).values({ organizationId, role: "owner", userId: owner.id }),
    subscriptionFixture({ plan: "brand", referenceId: organizationId }),
    db.update(tables.users).set({ name: "Leo Costa" }).where(eq(tables.users.id, site.owner.id)),
    db
      .update(tables.users)
      .set({ emailVerified: true, name: "Mira Okafor" })
      .where(eq(tables.users.id, owner.id)),
  ]);

  return { ...site, organizationId, page };
}

type Company = Awaited<ReturnType<typeof company>>;

/** What the company's AI suggested, waiting for someone to approve it. */
async function propose(
  { organizationId, owner }: Company,
  proposed: Pick<typeof tables.contentFixes.$inferInsert, "changes" | "reason" | "unit" | "unitId">,
) {
  const batchId = randomUUID();
  const clientId = `claude-${batchId}`;

  await db
    .insert(tables.oauthClients)
    .values({ clientId, name: "Claude", redirectUris: ["https://claude.example/callback"] });

  await db
    .insert(tables.contentFixes)
    .values({
      ...proposed,
      batchId,
      effects: [],
      media: [],
      organizationId,
      proposerClientId: clientId,
      proposerId: owner.id,
    });

  return batchId;
}

function proposeLine(brand: Company) {
  const { id, line } = brand.page;
  const fields = [{ after: "Invoices that get paid on time.", before: line, field: "line" }];

  return propose(brand, {
    changes: [{ fields, id, model: "BrandPage", op: "set", roots: {} }],
    reason: "Visitors ask about unpaid invoices more than slow ones.",
    unit: "brandPage",
    unitId: id,
  });
}

const LOOK = {
  colors: { button: "#1f6b57", page: "#fbf7ef", text: "#22302b" },
  corner: "pill",
  dark: { button: "#7fd1b9", page: "#101715", text: "#eef3f1" },
  text: { fontId: null, kind: "sans" },
  title: { fontId: null, kind: "serif", tracking: -10, weight: 500 },
};

/** Opens what waits as someone without a passkey, who makes one to confirm it. */
async function openApproval({
  batchId,
  brand,
  owner,
  page,
}: {
  batchId: string;
  brand: Company;
  owner: E2EUser;
  page: Page;
}) {
  const dashboard = `https://${brand.organization.slug}.zoonk.app/dashboard/changes/${batchId}`;
  const approve = page.getByRole("button", { name: "Confirm with passkey" });
  await page.route(`${dashboard}**`, (route) => route.fulfill({ body: "Dashboard" }));
  await addAuthenticator(page);
  await page.goto(`/approve/changes/${batchId}`);

  return {
    confirm: async () => {
      await approve.click();

      await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

      const code = await getOTPForEmail(owner.email);
      await page.getByRole("textbox", { name: "Code from the email" }).fill(code ?? "");
      await page.getByRole("button", { name: "Create passkey" }).click();
      await approve.click();
      await page.waitForURL(dashboard);
    },
  };
}

test.describe("Approving for a company", () => {
  test("someone without a passkey reads a change, sets one up and publishes it", async ({
    authenticatedPage: page,
    withProgressUser: owner,
  }) => {
    const brand = await company(owner);
    const batchId = await proposeLine(brand);
    const { confirm } = await openApproval({ batchId, brand, owner, page });

    await expect(page.getByRole("heading", { name: "Publish this change?" })).toBeVisible();
    await expect(page.getByText("Proposed by Leo Costa via Claude")).toBeVisible();
    await expect(page.getByRole("insertion").first()).toBeVisible();

    await confirm();

    await expect(
      db.query.brandPages.findFirst({ where: { id: brand.page.id } }).then(foundRow),
    ).resolves.toMatchObject({ line: "Invoices that get paid on time." });

    await page.goto(`/approve/changes/${batchId}`);

    await expect(page.getByRole("heading", { name: "Change published" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirm with passkey" })).toBeHidden();
  });

  test("someone who just signed in with a code sets a passkey up without another", async ({
    baseURL,
    noProgressUser: owner,
    page,
  }) => {
    const brand = await company(owner);
    const batchId = await proposeLine(brand);
    await addAuthenticator(page);
    const headers = { origin: new URL(baseURL ?? "").origin };
    const { email } = owner;

    await page.request.post("/api/auth/email-otp/send-verification-otp", {
      data: { email, type: "sign-in" },
      headers,
    });

    const otp = await getOTPForEmail(email);
    await page.request.post("/api/auth/sign-in/email-otp", { data: { email, otp }, headers });

    await page.goto(`/approve/changes/${batchId}`);
    await page.getByRole("button", { name: "Confirm with passkey" }).click();
    await page.getByRole("button", { name: "Create passkey" }).click();

    await expect(page.getByRole("heading", { name: "Publish this change?" })).toBeVisible();
    await expect(db.$count(tables.passkeys, eq(tables.passkeys.userId, owner.id))).resolves.toBe(1);
    await expect(getOTPForEmail(email, 1)).resolves.toBeNull();
  });

  test("an owner approves the look their AI suggested from a sample of the page", async ({
    authenticatedPage: page,
    withProgressUser: owner,
  }) => {
    const brand = await company(owner);
    const { organizationId, site } = brand;

    const batchId = await propose(brand, {
      changes: [
        {
          fields: [{ after: LOOK, before: null, field: "look" }],
          id: site.id,
          model: "BrandSite",
          op: "set",
          roots: {},
        },
      ],
      reason: "From your design tokens.",
      unit: "organization",
      unitId: organizationId,
    });

    const { confirm } = await openApproval({ batchId, brand, owner, page });

    const suggested = page.getByRole("img", { name: /^Page #fbf7ef, text #22302b/u });
    const sample = suggested.locator("[data-look-scope]");

    await expect(sample).toHaveCSS("background-color", "rgb(251, 247, 239)");
    await expect(sample).toContainText("Invoices for people who work for themselves.");

    await page.getByRole("button", { name: "Dark mode colors" }).click();

    await expect(sample).toHaveCSS("background-color", "rgb(16, 23, 21)");

    await confirm();

    await expect(
      db.query.brandSites.findFirst({ where: { organizationId } }).then(foundRow),
    ).resolves.toMatchObject({ look: LOOK });
  });
});
