import { describe, expect, it } from "vitest";
import { toCertificateReading } from "./certificate-reading";

const NINA = { country: "US", name: "Nina Park", today: "2026-12-23" };

const PAPER = {
  doneOn: "September 14, 2026",
  givenBy: "Hudson Safety School",
  person: "Nina Park",
  subject: "certificate" as const,
  title: "First aid",
  validUntil: "September 14, 2028",
};

describe(toCertificateReading, () => {
  it("fills in what the paper says", () => {
    expect(toCertificateReading(PAPER, NINA)).toStrictEqual({
      otherName: null,
      said: {
        doneOn: "2026-09-14",
        givenBy: "Hudson Safety School",
        title: "First aid",
        validUntil: "2028-09-14",
      },
      subject: "certificate",
    });
  });

  it("asks about a name that isn’t theirs", () => {
    expect(toCertificateReading({ ...PAPER, person: "Nina Parker" }, NINA).otherName).toBe(
      "Nina Parker",
    );
  });

  it("leaves blank a day that hasn’t come, and an end before its start", () => {
    const { said } = toCertificateReading({ ...PAPER, doneOn: "January 5, 2027" }, NINA);
    const { said: turned } = toCertificateReading({ ...PAPER, validUntil: "01/02/2020" }, NINA);

    expect(said.doneOn).toBeNull();
    expect(turned).toMatchObject({ doneOn: "2026-09-14", validUntil: null });
  });

  it("reads 03/11 as the country writes it, unless the paper settles it", () => {
    const paper = { ...PAPER, doneOn: "03/11/2025", validUntil: null };
    const brazil = { ...NINA, country: "BR" };

    expect(toCertificateReading(paper, NINA).said.doneOn).toBe("2025-03-11");
    expect(toCertificateReading(paper, brazil).said.doneOn).toBe("2025-11-03");

    expect(toCertificateReading({ ...paper, validUntil: "25/11/2027" }, NINA).said.doneOn).toBe(
      "2025-11-03",
    );
  });

  it.each([
    ["山田 太郎", "山田太郎", null],
    ["김민수", "김 민수", null],
    ["山田 花子", "山田太郎", "山田 花子"],
    ["佐々木", "佐々木", "佐々木"],
  ])("reads %s on the paper of %s, however either writes the space", (person, name, otherName) => {
    expect(toCertificateReading({ ...PAPER, person }, { ...NINA, name }).otherName).toBe(otherName);
  });
});
