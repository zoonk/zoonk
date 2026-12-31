import "server-only";
import { type Browser, chromium } from "playwright-core";

/**
 * With graphics on, every page is drawn by a GPU emulated on the CPU. The package takes a file it's
 * still writing for a finished one, so only one caller may unpack it.
 */
async function unpackBrowser() {
  const { default: serverless } = await import("@sparticuz/chromium");
  serverless.setGraphicsMode = false;
  return { args: serverless.args, executablePath: await serverless.executablePath() };
}

let unpacked: ReturnType<typeof unpackBrowser> | null = null;

/**
 * Vercel's functions have no browser, so they unpack one made for them. Anywhere else it's the one
 * Playwright's tests use. Either way it gets none of our environment: what it draws was written by a
 * model.
 */
export async function launchBrowser(): Promise<Browser> {
  if (!process.env.VERCEL) {
    return chromium.launch({ env: {} });
  }

  unpacked ??= unpackBrowser().catch((error: unknown) => {
    unpacked = null;
    throw error;
  });

  return chromium.launch({
    ...(await unpacked),
    env: {
      FONTCONFIG_PATH: "/tmp/fonts",
      HOME: "/tmp",
      LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
    },
    headless: true,
  });
}
