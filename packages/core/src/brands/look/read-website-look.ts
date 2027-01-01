import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { limitFunction } from "p-limit";
import { type BrowserContext, type Page, type Route } from "playwright-core";
import { z } from "zod";
import { launchBrowser } from "../../library/drawings/page/launch-browser";
import { readPageScripts } from "../../library/drawings/page/page-scripts";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { decodePage } from "../../library/sources/decode-page";
import { type FetchedDocument, fetchDocument } from "../../library/sources/fetch-document";
import { type FontFace, type PickedFace, pickTypeface, readFontFaces } from "./font-faces";
import { type LookColors } from "./look-contract";
import { type SeenLook } from "./page/read-look";

/** Someone is waiting for their page, which goes on without a look. */
const DEADLINE_MS = 12_000;
const LOAD_MS = 6000;
const MOST_FILES = 120;
const MOST_FILE_BYTES = 3_000_000;
const MOST_BYTES = 8_000_000;
const AT_ONCE = 8;
const SCREEN = { height: 900, width: 1440 };

/** Fewer letters than any real home page has: a wall, a notice or a page its scripts draw. */
const LEAST_LETTERS = 500;
const LEAST_TITLES = 2;

const REGULAR = 400;
const BOLD = 600;

const SCRIPTS = [
  "library/drawings/page/scripts/css.ts",
  "brands/look/page/votes.ts",
  "brands/look/page/colors.ts",
  "brands/look/page/words.ts",
  "brands/look/page/read-look.ts",
];

const face = z.object({ family: z.string(), tracking: z.number(), weight: z.number() }).nullable();
const color = z.string().regex(/^#[\da-f]{6}$/u);

/** A stranger's page answered it, so it's a claim like any other. */
const seenSchema: z.ZodType<SeenLook> = z.object({
  body: face,
  colors: z.object({ button: color.nullable(), page: color, text: color.nullable() }),
  corner: z.number().nullable(),
  letters: z.number(),
  title: face,
  titles: z.number(),
});

type Assets = {
  /** The typefaces' files the page asked for. */
  asked: Set<string>;
  faces: FontFace[];
  /** Stylesheets that didn't come. */
  lost: number;
  sheets: number;
};

export type WebsiteLook = {
  colors: LookColors;
  /** The main button's corner, as a share of its height. */
  corner: number | null;
  dark: LookColors | null;
  text: PickedFace;
  title: PickedFace & { tracking: number; weight: number };
};

const isSecure = ({ protocol }: URL) => protocol === "https:";

/**
 * Answers a page's requests with what our own fetcher finds at public addresses. The page itself has
 * no network, and gets only its styles: a picture or a typeface is never opened here.
 */
function createServer(site: string) {
  const domain = toRegistrableDomain(site);
  const assets: Assets = { asked: new Set(), faces: [], lost: 0, sheets: 0 };
  const deadline = Date.now() + DEADLINE_MS;
  let filesLeft = MOST_FILES;
  let bytesLeft = MOST_BYTES;
  let hasPage = false;

  const fetchFile = async (url: string, stays: boolean): Promise<FetchedDocument | null> => {
    if (filesLeft === 0 || bytesLeft <= 0 || !URL.canParse(url) || !isSecure(new URL(url))) {
      return null;
    }

    filesLeft -= 1;

    // oxlint-disable-next-line zoonk/no-silent-catch -- A page that lost its styles isn't read, and one file less changes nothing.
    const { data } = await safeAsync(() =>
      fetchDocument(url, {
        allowRedirect: (target) =>
          isSecure(target) && (!stays || toRegistrableDomain(target.href) === domain),
        deadlineMs: Math.max(1, deadline - Date.now()),
        maxBytes: Math.min(MOST_FILE_BYTES, bytesLeft),
      }),
    );

    bytesLeft -= data?.bytes.byteLength ?? 0;
    return data;
  };

  // What's left is counted as each file comes, so only a few are on their way at a time.
  const load = limitFunction(fetchFile, { concurrency: AT_ONCE });

  const answer = async (route: Route, file: FetchedDocument, isHtml: boolean) => {
    const text = decodePage({ bytes: file.bytes, charset: file.charset, isHtml });
    assets.faces.push(...readFontFaces(text, file.url));

    await route.fulfill({
      body: text,
      contentType: `${isHtml ? "text/html" : "text/css"}; charset=utf-8`,
      headers: { "access-control-allow-origin": "*" },
    });
  };

  const serve = async (route: Route) => {
    const request = route.request();
    const kind = request.resourceType();
    const url = request.url();

    if (kind === "font") {
      assets.asked.add(url);
    }

    if (kind === "document" && !hasPage) {
      hasPage = true;
      const page = await load(url, true);
      return page?.contentType.includes("html") ? answer(route, page, true) : route.abort();
    }

    if (kind === "stylesheet") {
      assets.sheets += 1;
      const sheet = await load(url, false);

      if (sheet?.contentType.includes("css")) {
        return answer(route, sheet, false);
      }

      assets.lost += 1;
    }

    // A page that sends its reader on stays as it is.
    return route.abort("aborted");
  };

  return { assets, serve };
}

async function readScreen(page: Page, scheme: "dark" | "light"): Promise<SeenLook> {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });

  // What fades in or slides is read where it ends.
  await page.evaluate(() => {
    for (const moving of document.getAnimations()) {
      if (moving.effect?.getComputedTiming().endTime === Number.POSITIVE_INFINITY) {
        moving.cancel();
      } else {
        moving.finish();
      }
    }
  });

  const scripts = await readPageScripts(SCRIPTS);

  return seenSchema.parse(
    await page.evaluate(`(() => { "use strict"; ${scripts}\nreturn readLook(); })()`),
  );
}

/** Text in the browser's own face means no style reached it. */
const isUnstyled = (seen: SeenLook) =>
  /^(?:times|"times new roman")$/iu.test(seen.body?.family ?? "times");

function isRealPage(seen: SeenLook, { lost, sheets }: Assets): boolean {
  return (
    seen.letters >= LEAST_LETTERS &&
    seen.titles >= LEAST_TITLES &&
    !isUnstyled(seen) &&
    lost * 2 <= sheets
  );
}

/** Its three colors, once the page is known to have words people can read. */
function toColors({ colors: { button, page, text } }: SeenLook): LookColors | null {
  return text ? { button: button ?? text, page, text } : null;
}

function toLook({
  assets: { asked, faces },
  dark,
  light,
}: {
  assets: Assets;
  dark: SeenLook;
  light: SeenLook;
}): WebsiteLook | null {
  const colors = toColors(light);

  if (!colors) {
    return null;
  }

  const body = light.body?.family ?? "";
  const { family, tracking, weight } = light.title ?? { family: body, tracking: 0, weight: BOLD };
  const text = pickTypeface({ asked, faces, stack: body, weights: [REGULAR, BOLD] });
  const title = pickTypeface({ asked, faces, stack: family, weights: [weight] });

  return {
    colors,
    corner: light.corner,
    dark: dark.colors.page === colors.page ? null : toColors(dark),
    text,
    // One its site keeps for itself is nearer its text's face than a device's.
    title: {
      ...(title.family ? title : { ...text, ...(text.family ? {} : { kind: title.kind }) }),
      tracking,
      weight,
    },
  };
}

async function readIn(context: BrowserContext, site: string): Promise<WebsiteLook | null> {
  const { assets, serve } = createServer(site);
  await context.route("**/*", serve);
  const page = await context.newPage();

  // oxlint-disable-next-line zoonk/no-silent-catch -- A site that refuses us or is too slow has no look to read.
  const { data: opened } = await safeAsync(() =>
    page.goto(site, { timeout: DEADLINE_MS, waitUntil: "domcontentloaded" }),
  );

  if (!opened?.ok()) {
    return null;
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- A stylesheet still on its way is counted as lost.
  await page.waitForLoadState("load", { timeout: LOAD_MS }).catch(() => null);

  // oxlint-disable-next-line zoonk/no-silent-catch -- A page can break what reads it, by what its own parts are called, and then it has no look to read.
  const { data: look } = await safeAsync(async () => {
    const light = await readScreen(page, "light");

    return isRealPage(light, assets)
      ? toLook({ assets, dark: await readScreen(page, "dark"), light })
      : null;
  });

  return look;
}

/**
 * What a company's home page looks like. The site's own code never runs, and the browser that draws
 * it has no network. Null for a site that refuses us, shows a notice or loses its styles.
 */
export async function readWebsiteLook(site: string): Promise<WebsiteLook | null> {
  const browser = await launchBrowser();
  const timer = setTimeout(() => void browser.close(), DEADLINE_MS * 2);

  try {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      serviceWorkers: "block",
      viewport: SCREEN,
    });

    return await readIn(context, site);
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
}
