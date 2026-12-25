import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { getOTPForEmail } from "@zoonk/e2e/fixtures/login-codes";
import { type E2EUser } from "@zoonk/e2e/fixtures/users";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { type Page, expect, test } from "./fixtures";

/** A browser whose device makes and signs with passkeys, as a phone's screen lock does. */
async function addAuthenticator(page: Page) {
  const client = await page.context().newCDPSession(page);
  await client.send("WebAuthn.enable");

  await client.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      automaticPresenceSimulation: true,
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      protocol: "ctap2",
      transport: "internal",
    },
  });
}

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

async function proposeLine({ organizationId, owner, page }: Awaited<ReturnType<typeof company>>) {
  const batchId = randomUUID();
  const clientId = `claude-${batchId}`;

  await db
    .insert(tables.oauthClients)
    .values({ clientId, name: "Claude", redirectUris: ["https://claude.example/callback"] });

  await db
    .insert(tables.contentFixes)
    .values({
      batchId,
      changes: [
        {
          fields: [{ after: "Invoices that get paid on time.", before: page.line, field: "line" }],
          id: page.id,
          model: "BrandPage",
          op: "set",
          roots: {},
        },
      ],
      effects: [],
      media: [],
      organizationId,
      proposerClientId: clientId,
      proposerId: owner.id,
      reason: "Visitors ask about unpaid invoices more than slow ones.",
      unit: "brandPage",
      unitId: page.id,
    });

  return batchId;
}

test.describe("Approving for a company", () => {
  test("someone without a passkey reads a change, sets one up and publishes it", async ({
    authenticatedPage: page,
    withProgressUser: owner,
  }) => {
    const brand = await company(owner);
    const batchId = await proposeLine(brand);
    const dashboard = `https://${brand.organization.slug}.zoonk.app/dashboard/changes/${batchId}`;
    await page.route(`${dashboard}**`, (route) => route.fulfill({ body: "Dashboard" }));
    await addAuthenticator(page);

    await page.goto(`/approve/changes/${batchId}`);

    await expect(page.getByRole("heading", { name: "Publish this change?" })).toBeVisible();
    await expect(page.getByText("Proposed by Leo Costa via Claude")).toBeVisible();
    await expect(page.getByRole("insertion").first()).toBeVisible();

    await page.getByRole("button", { name: "Confirm with passkey" }).click();

    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

    const code = await getOTPForEmail(owner.email);
    await page.getByRole("textbox", { name: "Code from the email" }).fill(code ?? "");

    await page.getByRole("button", { name: "Create passkey" }).click();
    await page.getByRole("button", { name: "Confirm with passkey" }).click();
    await page.waitForURL(dashboard);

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
});
