import { Response as FileResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { requestedUrl } from "../../_test-utils/served-pages";
import { readWebsiteLook } from "./read-website-look";

vi.mock("undici", async (original) => ({ ...(await original<object>()), fetch: vi.fn() }));

const SITE = "https://halden.example/";

const WORDS = "A lamp that turns on before you find the switch, and off once you sleep. ".repeat(
  12,
);

const STYLES = `
  @font-face { font-family: Halden; font-weight: 400; src: url(/halden.woff2) format("woff2"); }
  @font-face { font-family: Moss; font-weight: 500; src: url(/moss.woff2) format("woff2"); }
  body { background: #fbf7ef; color: #22302b; font: 400 16px Halden, Arial, sans-serif; margin: 0; }
  h1, h2 { font: 500 48px Moss, Georgia, serif; letter-spacing: -0.48px; }
  .buy { background: #1f6b57; border-radius: 8px; color: #fff; display: inline-block; font-size: 16px; padding: 10px 24px; transition: background 1s; }
  img { height: 900px; width: 1000px; }
`;

const page = (body: string, head = "") =>
  `<!doctype html><title>Halden</title><link rel="stylesheet" href="/site.css">${head}${body}`;

const HOME = `
  <header><a href="/shop">Shop</a></header>
  <h1>Light that knows the room</h1><p>${WORDS}</p><a class="buy" href="/buy">Buy a lamp</a>
  <h2>Made to be repaired</h2><p>${WORDS}</p><img src="/lamp.jpg">`;

type File = { body: string; status?: number; type?: string };

/** Answers each address of the site, and says which were asked for. */
function serve(files: Record<string, File | string>): string[] {
  const asked: string[] = [];

  vi.mocked(fetch).mockImplementation(async (input) => {
    const { pathname } = new URL(requestedUrl(input));
    asked.push(pathname);
    const found = files[pathname] ?? { body: "", status: 404 };
    const file = typeof found === "string" ? { body: found } : found;
    const type = pathname.endsWith(".css") ? "text/css" : "text/html; charset=utf-8";

    return new FileResponse(file.body, {
      headers: { "content-type": file.type ?? type },
      status: file.status ?? 200,
    });
  });

  return asked;
}

describe(readWebsiteLook, () => {
  it("reads a site's colors, corners and typefaces without running it or opening its files", async () => {
    const asked = serve({
      "/": page(
        HOME,
        `<script>document.documentElement.innerHTML = "<body style='background:#f0f'>hacked"</script><script src="/app.js"></script>`,
      ),
      "/site.css": STYLES,
    });

    await expect(readWebsiteLook(SITE)).resolves.toMatchObject({
      colors: { button: "#1f6b57", page: "#fbf7ef", text: "#22302b" },
      dark: null,
      text: { faces: [{ urls: [`${SITE}halden.woff2`] }], family: "Halden", kind: "sans" },
      title: {
        faces: [{ urls: [`${SITE}moss.woff2`] }],
        family: "Moss",
        kind: "serif",
        weight: 500,
      },
    });

    expect(asked.toSorted()).toStrictEqual(["/", "/site.css"]);
  });

  it("takes a season's colored band for what it is, and what the site shows at night", async () => {
    const band = `<section style="background:#8d3df5;color:#fff;padding:60px"><h2>Winter sale</h2><p>${WORDS}</p></section>`;

    serve({
      "/": page(`${HOME}${band}`),
      "/site.css": `${STYLES} @media (prefers-color-scheme: dark) { body { background: #101614; color: #e8efe9; } }`,
    });

    await expect(readWebsiteLook(SITE)).resolves.toMatchObject({
      colors: { page: "#fbf7ef" },
      dark: { button: "#1f6b57", page: "#101614", text: "#e8efe9" },
    });
  });

  it.each<[string, Record<string, File | string>]>([
    ["refuses us", { "/": { body: page(HOME), status: 403 }, "/site.css": STYLES }],
    [
      "answers with a notice",
      { "/": page("<h1>We’re working on it</h1><h2>Back soon</h2>"), "/site.css": STYLES },
    ],
    ["loses its styles", { "/": page(HOME) }],
    ["answers with a file that isn't a page", { "/": { body: "{}", type: "application/json" } }],
  ])("has nothing to read on a site that %s", async (_, files) => {
    serve(files);

    await expect(readWebsiteLook(SITE)).resolves.toBeNull();
  });
});
