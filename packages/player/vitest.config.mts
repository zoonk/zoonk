import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { assertBrowserLaunchAllowed } from "@zoonk/testing/browser-preflight";
import { REFUSE_LIVE_ZOONK_ARG, refuseLiveZoonk } from "@zoonk/testing/live-zoonk";
import { stalledRunReporter } from "@zoonk/testing/stalled-run-reporter";
import { type BrowserContext, type CDPSession, type Page, type Route } from "playwright";
import { configDefaults, defineConfig } from "vitest/config";
import { type BrowserCommand } from "vitest/node";

assertBrowserLaunchAllowed();

const browserTests = ["src/**/*.browser.test.tsx"];
const unitTests = ["src/**/*.test.ts", "src/**/*.test.tsx"];

const touchTests = ["src/**/*.touch.browser.test.tsx"];
const classicTests = ["src/**/*.classic.browser.test.tsx"];

const CI_BROWSER_CONNECT_TIMEOUT_MS = 90_000;
const STALLED_RUN_TIMEOUT_MS = 120_000;

/**
 * Chrome's raster pool can finish a tile in its background job and never wake the job that shows the
 * frame, so the page's next resize or scroll waits forever. Without best-effort tasks, no tile runs
 * in that job. Remove once https://issues.chromium.org/issues/590693531 ships in Playwright's Chromium.
 */
const launchOptions = { args: ["--disable-best-effort-tasks", REFUSE_LIVE_ZOONK_ARG] };

const nextImageShim = fileURLToPath(
  new URL("src/_test-utils/shims/next-image.tsx", import.meta.url),
);

const webHapticsShim = fileURLToPath(
  new URL("src/_test-utils/shims/web-haptics-react.ts", import.meta.url),
);

const runtimeRoutes = new WeakMap<BrowserContext, ReturnType<BrowserContext["route"]>>();

const serveLocalRuntimes: BrowserCommand<[]> = ({ context }) => {
  const installed = runtimeRoutes.get(context);

  if (installed) {
    return installed;
  }

  const routes = context.route(
    /^https:\/\/cdn\.jsdelivr\.net\/(?:pyodide\/v[^/]+\/full|npm\/sql\.js@[^/]+\/dist)\/[^/]+$/u,
    (route) => {
      const { pathname } = new URL(route.request().url());
      const directory = pathname.startsWith("/pyodide/") ? "pyodide" : "sql.js/dist";

      const path = fileURLToPath(
        new URL(`../core/node_modules/${directory}/${basename(pathname)}`, import.meta.url),
      );

      return route.fulfill({ headers: { "access-control-allow-origin": "*" }, path });
    },
  );

  runtimeRoutes.set(context, routes);
  return routes;
};

const emulateMedia: BrowserCommand<[Parameters<Page["emulateMedia"]>[0]]> = async (
  { page },
  media,
) => {
  await page.emulateMedia(media);
};

type TouchStep = {
  at?: number;
  touchPoints: { x: number; y: number }[];
  type: "touchEnd" | "touchMove" | "touchStart";
  waitMs?: number;
};

const touchSessions = new WeakMap<Page, Promise<CDPSession>>();

const touch: BrowserCommand<[TouchStep[]]> = async ({ page }, steps) => {
  const opening = touchSessions.get(page) ?? page.context().newCDPSession(page);
  touchSessions.set(page, opening);
  const session = await opening;

  for (const { at, touchPoints, type, waitMs = 0 } of steps) {
    if (waitMs > 0) {
      // oxlint-disable-next-line no-await-in-loop -- The finger rests before its next touch.
      await new Promise((resolve) => {
        setTimeout(resolve, waitMs);
      });
    }

    // oxlint-disable-next-line no-await-in-loop -- A finger's touches reach the page in order.
    await session.send("Input.dispatchTouchEvent", {
      touchPoints,
      type,
      ...(at === undefined ? {} : { timestamp: at / 1000 }),
    });
  }
};

/** A 3 × 2 grey PNG: the shape a scene is drawn at, small enough to inline. */
const SCENE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAADklEQVR4nGM4AwMMcBYAj4QOWXZs8u4AAAAASUVORK5CYII=",
  "base64",
);

type HeldPictures = { answered: Set<string>; waiting: Map<string, Route> };

const heldPictures = new WeakMap<Page, HeldPictures>();

function sendPicture(route: Route) {
  return route.fulfill({ body: SCENE_PNG, contentType: "image/png" });
}

const holdPictures: BrowserCommand<[]> = async ({ page }) => {
  if (heldPictures.has(page)) {
    return;
  }

  const held: HeldPictures = { answered: new Set(), waiting: new Map() };
  heldPictures.set(page, held);

  await page.context().route("**/held-pictures/**", (route) => {
    const url = new URL(route.request().url());

    if (url.searchParams.has("probe")) {
      return route.fulfill({ status: 204 });
    }

    if (held.answered.has(url.pathname)) {
      return sendPicture(route);
    }

    held.waiting.set(url.pathname, route);
  });
};

const answerPicture: BrowserCommand<[string]> = async ({ page }, path) => {
  const held = heldPictures.get(page);
  held?.answered.add(path);
  const route = held?.waiting.get(path);

  if (route) {
    await sendPicture(route);
  }
};

const servedRecordings = new Map<string, Buffer>();

/** Drops every request for a recording until `serveRecording` gives its file. */
const dropRecording: BrowserCommand<[string]> = ({ page }, path) =>
  page.context().route(`**${path}`, (route) => {
    const body = servedRecordings.get(path);
    return body ? route.fulfill({ body, contentType: "audio/wav" }) : route.abort();
  });

const serveRecording: BrowserCommand<[string, string]> = (_context, path, base64) => {
  servedRecordings.set(path, Buffer.from(base64, "base64"));
};

const tap: BrowserCommand<[{ x: number; y: number }]> = async ({ page }, { x, y }) => {
  await page.touchscreen.tap(x, y);
};

export default defineConfig({
  // Discovering a dependency mid-test makes Vite reload the page; prebundle lazy imports too.
  optimizeDeps: {
    include: [
      "@streamdown/math",
      "@streamdown/mermaid",
      "@zoonk/core > d3-geo",
      "@zoonk/learn > katex",
      "@zoonk/ui > @base-ui/react/alert-dialog",
      "@zoonk/ui > @base-ui/react/autocomplete",
      "@zoonk/ui > @base-ui/react/checkbox",
      "@zoonk/ui > @base-ui/react/radio",
      "@zoonk/ui > @base-ui/react/radio-group",
      "@zoonk/ui > @base-ui/react/scroll-area",
      "@zoonk/ui > @base-ui/react/slider",
      "@zoonk/ui > @base-ui/react/switch",
      "@zoonk/ui > @base-ui/react/tabs",
      "@zoonk/ui > @base-ui/react/toggle",
      "@zoonk/utils > mdast-util-from-markdown",
      "@zoonk/utils > mdast-util-gfm",
      "@zoonk/utils > micromark-extension-gfm",
      "abcjs",
      "axe-core",
      "react-dom/client",
      "react-dom/server",
      "rehype-katex",
      "smplr",
      "streamdown",
    ],
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "next/image": nextImageShim, "web-haptics/react": webHapticsShim },
    tsconfigPaths: true,
  },
  test: {
    env: refuseLiveZoonk(),
    projects: [
      {
        extends: true,
        test: { environment: "node", exclude: browserTests, include: unitTests, name: "unit" },
      },
      {
        extends: true,
        test: {
          browser: {
            commands: {
              answerPicture,
              dropRecording,
              emulateMedia,
              holdPictures,
              serveLocalRuntimes,
              serveRecording,
              tap,
              touch,
            },
            connectTimeout: process.env.CI ? CI_BROWSER_CONNECT_TIMEOUT_MS : undefined,
            enabled: true,
            headless: true,
            instances: [
              { browser: "chromium", exclude: [...touchTests, ...classicTests], name: "chromium" },
              {
                browser: "chromium",
                include: classicTests,
                name: "chromium-classic",
                provider: playwright({
                  launchOptions: {
                    args: [...launchOptions.args, "--disable-features=OverlayScrollbar"],
                    ignoreDefaultArgs: ["--hide-scrollbars"],
                  },
                }),
              },
              {
                browser: "chromium",
                include: touchTests,
                name: "chromium-touch",
                // A touch screen without `isMobile`, whose layout viewport would scale the frame.
                provider: playwright({ contextOptions: { hasTouch: true }, launchOptions }),
                viewport: { height: 812, width: 375 },
              },
            ],
            locators: { exact: false },
            provider: playwright({ launchOptions }),
            viewport: { height: 720, width: 1280 },
          },
          include: browserTests,
          name: "browser",
          setupFiles: ["./src/_test-utils/browser-setup.ts"],
        },
      },
    ],
    reporters: [
      ...configDefaults.reporters,
      stalledRunReporter({
        quietMs: STALLED_RUN_TIMEOUT_MS,
        stacksFolder: fileURLToPath(new URL(".vitest/stalled-run", import.meta.url)),
      }),
    ],
  },
});
