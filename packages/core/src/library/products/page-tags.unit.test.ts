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

    expect(readHtml(html)).toMatchObject({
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

  it("reads what the owner writes to say what the page is, never an entry on it", () => {
    const html = `<html><head><title>Our products | Lumen</title>
      <meta name="description" content="Everything Lumen makes."></head><body>
      <nav><a href="/">Home</a></nav>
      <h1>Lumen products</h1><p>Tools we build and run.</p>
      <h2>Orbit Notes</h2><p>Take notes.</p><a href="https://orbit.example/">Visit</a>
      <a href="https://lumen.example/beam"><h3>Beam</h3></a>
      <a href="https://glow.example/" aria-label="Glow website"></a>
      <a href="https://dot.example/"><svg></svg></a></body></html>`;

    expect(readHtml(html)).toMatchObject({
      heading: {
        description: "Everything Lumen makes.",
        title: "Our products | Lumen",
        topHeading: "Lumen products",
      },
      namedLinks: [
        { name: "Home", url: "https://orbit.example/" },
        { name: "Visit", url: "https://orbit.example/" },
        { name: "Beam", url: "https://lumen.example/beam" },
        { name: "Glow website", url: "https://glow.example/" },
        { name: "Beam", url: "https://dot.example/" },
      ],
      textLength: 78,
    });
  });

  it("reads a page nested thousands of elements deep", () => {
    const html = `${"<div>".repeat(50_000)}<h1>Orbit Notes</h1>${"</div>".repeat(50_000)}`;

    expect(readHtml(html).heading.topHeading).toBe("Orbit Notes");
  });

  it("counts only the text a reader sees, never the page's indentation", () => {
    const indented = `<body>${`<div>\n${" ".repeat(400)}<p>Orbit</p>\n</div>`.repeat(10)}</body>`;

    expect(readHtml(indented).textLength).toBe("Orbit ".repeat(10).trim().length);
  });
});
