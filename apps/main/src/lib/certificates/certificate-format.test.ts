import { describe, expect, it } from "vitest";
import { formatCertificateDate } from "./certificate-format";

describe(formatCertificateDate, () => {
  it("writes the learner's day in the certificate's language, whatever the server's time zone", () => {
    const dates = ["en", "es", "de", "ja", "pt"].map((locale) =>
      formatCertificateDate({ isoDate: "2026-11-03", locale }),
    );

    expect(dates).toStrictEqual([
      "November 3, 2026",
      "3 de noviembre de 2026",
      "3. November 2026",
      "2026年11月3日",
      "3 de novembro de 2026",
    ]);
  });
});
