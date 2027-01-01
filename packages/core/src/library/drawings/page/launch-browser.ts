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

/** Sends all it could ask for, this machine included, to an address nobody answers at. */
const OFFLINE = ["--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=<-loopback>"];

/**
 * Vercel's functions have no browser, so they unpack one made for them. Anywhere else it's the one
 * Playwright's tests use. Either way it gets none of our environment and no network: what it draws
 * was written by a model or a stranger, and what that asks for comes from us (`page.route`).
 */
export async function launchBrowser(): Promise<Browser> {
  if (!process.env.VERCEL) {
    return chromium.launch({ args: OFFLINE, env: {} });
  }

  unpacked ??= unpackBrowser().catch((error: unknown) => {
    unpacked = null;
    throw error;
  });

  const { args, executablePath } = await unpacked;

  return chromium.launch({
    args: [...args, ...OFFLINE],
    env: {
      FONTCONFIG_PATH: "/tmp/fonts",
      HOME: "/tmp",
      LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
    },
    executablePath,
    headless: true,
  });
}
