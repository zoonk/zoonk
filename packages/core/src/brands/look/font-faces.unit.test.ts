import { describe, expect, it } from "vitest";
import { pickTypeface, readFontFaces, toTypefaceName } from "./font-faces";

const SITE = "https://lamps.example/styles/site.css";

const CSS = `
@font-face { font-family: "Halden"; font-weight: 400; src: url("../fonts/halden.eot"), url("../fonts/halden.woff") format("woff"), url("../fonts/halden.woff2") format("woff2"); unicode-range: U+0000-00FF, U+4?? }
@font-face{font-family:Halden;font-weight:bold;src:url(/fonts/halden-bold.woff2)}
@font-face{font-family:Halden;font-style:italic;src:url(/fonts/halden-italic.woff2)}
@font-face{font-family:'Moss Serif';font-weight:300 700;src:url(data:font/woff2;base64,AAAA),url(https://cdn.example/moss.woff2)}
`;

const NOTHING_ASKED = new Set<string>();

describe(readFontFaces, () => {
  it("reads each typeface's files, the smallest format first, with the letters it's for", () => {
    const [regular, bold, , serif] = readFontFaces(CSS, SITE);

    expect(regular).toMatchObject({
      family: "Halden",
      letters: [
        [0, 255],
        [1024, 1279],
      ],
      urls: ["https://lamps.example/fonts/halden.woff2", "https://lamps.example/fonts/halden.woff"],
      weights: { from: 400, to: 400 },
    });

    expect(bold?.weights).toStrictEqual({ from: 700, to: 700 });
    expect(serif).toMatchObject({ family: "Moss Serif", urls: ["https://cdn.example/moss.woff2"] });
  });

  // One it couldn't keep would stop everything that reads the company's typefaces.
  it("keeps only letters and weights a typeface can have", () => {
    const [face] = readFontFaces(
      "@font-face{font-family:Halden;font-weight:400.5 9999;src:url(/a.woff2);unicode-range:U+FFFFFFF,U+41-FFFFFFF}",
      SITE,
    );

    expect(face).toMatchObject({ letters: [[65, 1_114_111]], weights: { from: 401, to: 401 } });
  });

  it("isn't slowed down by a stylesheet that opens rules and closes none", () => {
    const started = performance.now();

    expect(readFontFaces("@font-face{".repeat(250_000), SITE)).toStrictEqual([]);

    for (const source of [
      "url(".repeat(1500),
      `url(${" ".repeat(7000)}`,
      `src:${" ".repeat(7000)}`,
    ]) {
      const rule = `@font-face{font-family:Halden;src:${source}}`;

      expect(readFontFaces(rule.repeat(400), SITE)).toStrictEqual([]);
    }

    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe(pickTypeface, () => {
  const faces = readFontFaces(CSS, SITE);

  const pick = (stack: string) =>
    pickTypeface({ asked: NOTHING_ASKED, faces, stack, weights: [400, 600] });

  it("takes the site's own typeface with a bold for the words that need one, never a slanted one", () => {
    const { faces: picked, family } = pick("Halden, Arial, sans-serif");

    expect(family).toBe("Halden");
    expect(picked.map(({ weights }) => weights.from)).toStrictEqual([400, 700]);
  });

  it("says what a device shows for one the site doesn't bring", () => {
    expect(pick('Tobias, "Times New Roman", sans-serif')).toMatchObject({
      faces: [],
      kind: "serif",
    });
    // One named after a device's own never comes up on a device that has it.
    expect(pick("Arial, Halden, sans-serif")).toMatchObject({ faces: [], kind: "sans" });
  });
});

describe(toTypefaceName, () => {
  it("reads as its own name, whatever built the site", () => {
    expect(toTypefaceName("__DM_Sans_b91aa7")).toBe("DM Sans");
    expect(toTypefaceName("Halden")).toBe("Halden");
  });
});
