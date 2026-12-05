import { describe, expect, it } from "vitest";
import { readPageTags } from "./page-tags";

const BASE = "https://orbit.example/notes/";

function readHtml(html: string) {
  return readPageTags({ html, url: BASE });
}

describe(readPageTags, () => {
  it("reads absolute links, the touch icon and the share image", () => {
    const html = `<html><head>
      <link rel="icon" href="/favicon-32.png" sizes="32x32">
      <link rel='apple-touch-icon' href='/touch.png'>
      <meta property="og:image" content="https://cdn.orbit.example/share.png?a=1&amp;b=2">
    </head><body>
    <a href="../docs#start">Docs</a><a href="https://lumen.example">Lumen</a>
    <a href="mailto:hi@orbit.example">Mail</a><a href=/pricing>Pricing</a></body></html>`;

    expect(readHtml(html)).toStrictEqual({
      iconUrl: "https://orbit.example/touch.png",
      imageUrl: "https://cdn.orbit.example/share.png?a=1&b=2",
      links: [
        "https://orbit.example/docs",
        "https://lumen.example/",
        "https://orbit.example/pricing",
      ],
    });
  });

  it("prefers a scalable icon, then the largest bitmap", () => {
    const icons = `<link rel="icon" href="/16.png" sizes="16x16"><link rel="shortcut icon" href="/64.png" sizes="64x64">`;

    expect(readHtml(icons)).toMatchObject({ iconUrl: "https://orbit.example/64.png" });

    expect(readHtml(`${icons}<link rel="icon" href="/logo.svg">`)).toMatchObject({
      iconUrl: "https://orbit.example/logo.svg",
    });
  });

  it("reads a directory page with a hundred thousand links", () => {
    const html = `<ul>${"<li><a href='/x'>x</a></li>".repeat(130_000)}</ul>`;

    expect(readHtml(html).links).toStrictEqual(["https://orbit.example/x"]);
  });

  it("resolves links against the page's base address", () => {
    expect(
      readHtml(`<base href="https://cdn.orbit.example/"><a href="docs">Docs</a>`).links,
    ).toStrictEqual(["https://cdn.orbit.example/docs"]);
  });
});
