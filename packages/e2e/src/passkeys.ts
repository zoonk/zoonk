import { type Page } from "@playwright/test";

/** A browser whose device makes and signs with passkeys, as a phone's screen lock does. */
export async function addAuthenticator(page: Page) {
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

/** The last step of signing up in a browser with an authenticator (`addAuthenticator`), translated or not (`translatePage`). */
export async function skipPasskey(page: Page) {
  await page.waitForURL(/\/auth\/[a-z]{2}\/passkey/u);
  await page.getByRole("button", { name: /^\[?skip\]?$/iu }).click();
}
