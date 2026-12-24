import { describe, expect, it } from "vitest";
import { readPageIcons, readPageTags } from "./page-tags";

const BASE = "https://orbit.example/notes/";

function readHtml(html: string) {
  return readPageTags({ html, url: BASE });
}

describe(readPageTags, () => {
  it("reads absolute links and the share image", () => {
    const html = `<html><head>
      <meta property="og:image" content="https://cdn.orbit.example/share.png?a=1&amp;b=2">
    </head><body>
    <a href="../docs#start">Docs</a><a href="https://lumen.example">Lumen</a>
    <a href="mailto:hi@orbit.example">Mail</a><a href=/pricing>Pricing</a></body></html>`;

    expect(readHtml(html)).toMatchObject({
      imageUrl: "https://cdn.orbit.example/share.png?a=1&b=2",
      links: [
        "https://orbit.example/docs",
        "https://lumen.example/",
        "https://orbit.example/pricing",
      ],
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

describe(readPageIcons, () => {
  it("lists the phone's icon, then the scalable one, then from the largest", () => {
    const html = `<link rel="icon" href="/16.png" sizes="16x16"><link rel="shortcut icon" href="/64.png" sizes="64x64">
      <link rel="icon" href="/logo.svg"><link rel="apple-touch-icon" href="/57.png" sizes="57x57">
      <link rel="apple-touch-icon" href="/180.png" sizes="180x180"><link rel="manifest" href="/app.json">`;

    expect(readPageIcons({ html, url: BASE })).toMatchObject({
      icons: ["180", "57", "logo", "64", "16"].map(
        (name) => `https://orbit.example/${name}.${name === "logo" ? "svg" : "png"}`,
      ),
      manifestUrl: "https://orbit.example/app.json",
    });
  });

  it("reads the picture a header links home with, not the first one on the page", () => {
    const html = `<img src="/sale.jpg"><a href="/"><span>Skip</span></a>
      <a href="#gallery"><img src="/photo.jpg"></a>
      <a href="/"><img src="/orbit-logo.png"></a>`;

    expect(readPageIcons({ html, url: BASE }).homeLinkImage).toBe(
      "https://orbit.example/orbit-logo.png",
    );
  });
});
