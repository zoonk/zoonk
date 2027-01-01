import { beforeEach, describe, expect, it, vi } from "vitest";
import { type PageRead, readDocumentPage } from "./_utils/document-page";
import { listSitePages } from "./list-site-pages";
import { readSite } from "./read-site";

vi.mock("./_utils/document-page", () => ({
  hasOwnMarkdown: vi.fn(async () => false),
  readDocumentPage: vi.fn(),
}));

vi.mock("./list-site-pages", () => ({ listSitePages: vi.fn() }));

const BASE = "https://halden.example/help";
const at = (name: string) => `${BASE}/${name}`;

function toPage(url: string): PageRead {
  const page = { contentHash: url, mimeType: "text/html", text: "Text", title: "Page", url };
  return { heading: "", links: [], page, status: "read" };
}

/** The site lists `pages`; each of `redirects` leads to another address. */
function read({
  known,
  maxPages = 100,
  pages,
  redirects = {},
}: {
  known: string[];
  maxPages?: number;
  pages: string[];
  redirects?: Record<string, string>;
}) {
  vi.mocked(listSitePages).mockResolvedValue({ base: BASE, rules: [], urls: pages });

  vi.mocked(readDocumentPage).mockImplementation(({ url }) =>
    Promise.resolve(toPage(redirects[url] ?? url)),
  );

  return readSite({
    address: BASE,
    known,
    language: "en",
    maxPages,
    savePages: (saved) => Promise.resolve(saved.map((page) => page.url)),
  });
}

describe(readSite, () => {
  beforeEach(() => vi.clearAllMocks());

  it("drops the copy of a page that now leads to another", async () => {
    const redirects = { [at("a")]: at("b"), [at("c")]: `${at("c")}/` };
    const known = [`${at("a")}/`, at("b"), at("c")];

    await expect(
      read({ known, pages: ["a", "b", "c"].map((name) => at(name)), redirects }),
    ).resolves.toStrictEqual({ found: 2, gone: [`${at("a")}/`], status: "read" });
  });

  it("drops several pages the site joined into one it lists", async () => {
    const known = ["a", "b", "c"].map((name) => at(name));
    const redirects = Object.fromEntries(known.map((url) => [url, at("all")]));

    await expect(read({ known, pages: [at("all")], redirects })).resolves.toMatchObject({
      gone: known,
    });
  });

  it("keeps every copy while the site sends several pages to one it doesn't list", async () => {
    const pages = ["a", "b", "c", "d"].map((name) => at(name));
    const redirects = Object.fromEntries(pages.slice(0, 2).map((url) => [url, at("maintenance")]));

    await expect(read({ known: pages, pages, redirects })).resolves.toMatchObject({ gone: [] });
  });

  it("counts a moved site's pages without the ones left at its old address", async () => {
    const pages = Array.from({ length: 20 }, (_, index) => at(`page-${index}`));
    const known = Array.from({ length: 15 }, (_, index) => `https://old.example/${index}`);

    await expect(read({ known, maxPages: 12, pages })).resolves.toStrictEqual({
      found: 20,
      gone: known,
      status: "read",
    });
  });
});
