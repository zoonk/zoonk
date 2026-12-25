import { describe, expect, it } from "vitest";
import { getCertificateLinks } from "./certificate-links";

const COURSE = {
  audience: null,
  code: "K7QF2M9XHD4P",
  completedOn: "2026-03-09",
  courseLevel: null,
  language: "pt",
  level: null,
  recipientName: "Ana Souza",
  targetLanguage: null,
  title: "Física quântica do zero",
};

function getVersion(url: string): string | null {
  return new URL(url).searchParams.get("v");
}

describe(getCertificateLinks, () => {
  it("gives a renamed learner new image URLs, so a fresh share never shows the old name", () => {
    const before = getCertificateLinks(COURSE);
    const again = getCertificateLinks(COURSE);
    const renamed = getCertificateLinks({ ...COURSE, recipientName: "Ana Beatriz Souza" });
    const unnamed = getCertificateLinks({ ...COURSE, recipientName: null });

    expect(getVersion(again.imageUrls.print)).toBe(getVersion(before.imageUrls.print));
    expect(getVersion(renamed.imageUrls.print)).not.toBe(getVersion(before.imageUrls.print));
    expect(getVersion(unnamed.imageUrls.print)).not.toBe(getVersion(before.imageUrls.print));
  });

  it("draws images in the certificate's locale while the page opens in the visitor's", () => {
    const links = getCertificateLinks(COURSE);

    expect(links.path).toBe("/c/K7QF-2M9X-HD4P");
    expect(new URL(links.url).pathname).toBe("/c/K7QF-2M9X-HD4P");
    expect(new URL(links.imageUrls.print).pathname).toBe("/pt/c/K7QF2M9XHD4P/image/print.png");
    expect(new URL(links.imageUrls.screen).pathname).toBe("/pt/c/K7QF2M9XHD4P/image/screen.png");
    expect(new URL(links.imageUrls.link).pathname).toBe("/pt/c/K7QF2M9XHD4P/image/link.png");
    expect(new URL(links.imageUrls.post).pathname).toBe("/pt/c/K7QF2M9XHD4P/image/post.png");
  });

  it.each([
    ["practitioner", "Cardiology · Essentials"],
    [null, "Cardiology · Beginner"],
  ])("names a first level for %s as its course does", (audience, name) => {
    const { linkedInUrl } = getCertificateLinks({
      ...COURSE,
      audience,
      courseLevel: "beginner",
      language: "en",
      title: "Cardiology",
    });

    expect(new URL(linkedInUrl).searchParams.get("name")).toBe(name);
  });

  it("fills LinkedIn's certification form with the course, issuer, month and credential", () => {
    const { linkedInUrl, url } = getCertificateLinks(COURSE);
    const params = new URL(linkedInUrl).searchParams;

    expect(Object.fromEntries(params)).toStrictEqual({
      certId: "K7QF-2M9X-HD4P",
      certUrl: url,
      issueMonth: "3",
      issueYear: "2026",
      name: "Física quântica do zero",
      organizationName: "Zoonk",
      startTask: "CERTIFICATION_NAME",
    });
  });
});
