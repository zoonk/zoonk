import { describe, expect, it } from "vitest";
import { getCertificateFields, isSignedOnPaper } from "./certificate-fields";
import { findLawCard } from "./requirements";

const BRAZIL = { place: { country: "BR" } };
const CALIFORNIA = { place: { country: "US", region: "CA" } };
const NEW_YORK = { place: { country: "US", region: "NY" } };

describe(getCertificateFields, () => {
  it("has everything Brazil’s NR-1 wants on a certificate", () => {
    expect(getCertificateFields(findLawCard("br-call-center"), BRAZIL)).toStrictEqual([
      "date",
      "hours",
      "place",
      "instructors",
      "instructorQualifications",
      "primaryLanguage",
      "testResult",
    ]);
  });

  it("names the job and who taught it where the law wants them, as in California", () => {
    expect(
      getCertificateFields(findLawCard("us-work-violence-california"), CALIFORNIA),
    ).toStrictEqual([
      "date",
      "instructors",
      "instructorQualifications",
      "jobTitle",
      "primaryLanguage",
    ]);
  });

  it("keeps to the day and the language when no law says more", () => {
    expect(getCertificateFields(null, BRAZIL)).toStrictEqual(["date", "primaryLanguage"]);

    expect(getCertificateFields(findLawCard("br-harassment"), BRAZIL)).toStrictEqual([
      "date",
      "primaryLanguage",
    ]);
  });
});

describe(isSignedOnPaper, () => {
  it.each([
    ["br-machines", BRAZIL, true],
    ["br-heights", BRAZIL, true],
    ["br-harassment", BRAZIL, false],
    ["us-harassment-new-york", NEW_YORK, false],
  ])("%s: %o, on paper: %s", (id, facts, onPaper) => {
    expect(isSignedOnPaper(findLawCard(id), facts)).toBe(onPaper);
  });
});
