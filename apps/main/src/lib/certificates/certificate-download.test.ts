import { describe, expect, it } from "vitest";
import { getCertificateDownloadDisposition } from "./certificate-download";

describe(getCertificateDownloadDisposition, () => {
  it("keeps any script in filename* and an ASCII copy in filename", () => {
    const disposition = getCertificateDownloadDisposition({
      name: "Conceição O'Brien",
      title: "山田",
    });

    expect(disposition).toContain('filename="Conceicao O\'Brien - Zoonk.png"');

    expect(disposition).toContain(
      "filename*=UTF-8''Concei%C3%A7%C3%A3o%20O%27Brien%20-%20%E5%B1%B1%E7%94%B0%20-%20Zoonk.png",
    );
  });

  it("drops characters a file system refuses and leaves out a missing name", () => {
    expect(
      getCertificateDownloadDisposition({ name: null, title: 'Data: "A/B" testing\nbasics' }),
    ).toContain('filename="Data A B testing basics - Zoonk.png"');
  });
});
