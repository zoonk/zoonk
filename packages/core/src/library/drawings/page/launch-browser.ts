import "server-only";
import { type Browser, chromium } from "playwright-core";

/**
 * Vercel's functions have no browser, so they unpack one made for them. Anywhere else it's the one
 * Playwright's tests use. Either way it gets none of our environment: what it draws was written by a
 * model.
 */
export async function launchBrowser(): Promise<Browser> {
  if (!process.env.VERCEL) {
    return chromium.launch({ env: {} });
  }

  const { default: serverless } = await import("@sparticuz/chromium");

  return chromium.launch({
    args: serverless.args,
    env: {
      FONTCONFIG_PATH: "/tmp/fonts",
      HOME: "/tmp",
      LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
    },
    executablePath: await serverless.executablePath(),
    headless: true,
  });
}
