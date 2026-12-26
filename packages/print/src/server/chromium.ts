import { type LaunchOptions, chromium } from "playwright-core";

const LIMIT_MS = 180_000;

const unpacking: { path: Promise<string> | null } = { path: null };

async function unpackChromium(): Promise<string> {
  const { default: packed } = await import("@sparticuz/chromium");
  packed.setGraphicsMode = false;
  return packed.executablePath();
}

/** The package answers with the file as soon as it exists, so a second print would run it half written. */
async function unpackOnce(): Promise<string> {
  unpacking.path ??= unpackChromium();

  try {
    return await unpacking.path;
  } catch (error) {
    unpacking.path = null;
    throw error;
  }
}

/** Vercel's Linux has no browser of its own; a developer's Mac has the one Playwright keeps. */
async function getLaunchOptions(): Promise<LaunchOptions> {
  if (process.platform !== "linux") {
    return {};
  }

  return {
    args: ["--no-sandbox", "--no-zygote", "--in-process-gpu", "--font-render-hinting=none"],
    executablePath: await unpackOnce(),
  };
}

/** Runs `print` with a function that prints one HTML file, all in one browser. */
export async function withChromium<Printed>(
  print: (printFile: (url: string) => Promise<Uint8Array>) => Promise<Printed>,
): Promise<Printed> {
  const browser = await chromium.launch(await getLaunchOptions());

  try {
    const page = await browser.newPage({ javaScriptEnabled: false });
    page.setDefaultTimeout(LIMIT_MS);

    return await print(async (url) => {
      await page.goto(url);
      // A page counts as loaded before the fonts for rarer scripts are, and prints their letters blank.
      await page.evaluate(async () => document.fonts.ready);
      return page.pdf({ outline: true, preferCSSPageSize: true, tagged: true });
    });
  } finally {
    await browser.close();
  }
}
