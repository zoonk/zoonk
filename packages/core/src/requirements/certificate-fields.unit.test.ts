import { describe, expect, it } from "vitest";
import { getCertificateFields, isSignedOnPaper, listClassFields } from "./certificate-fields";
import { findLawCard } from "./requirements";
import { type LawReader } from "./where";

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

const listFor = (id: string, reader: LawReader, isOnScreen = false) => {
  const card = findLawCard(id);
  return card && listClassFields({ card, reader }, { isOnScreen });
};

describe(listClassFields, () => {
  it("asks for what each law wants on a certificate and the form doesn’t have, and nothing else", () => {
    expect(listFor("br-health-services", BRAZIL)).toStrictEqual([
      "hours",
      "instructorQualifications",
    ]);

    expect(listFor("us-health-violence-california", CALIFORNIA)).toStrictEqual([
      "instructorQualifications",
      "jobTitle",
    ]);

    expect(listFor("eu-job-safety", { place: { country: "DE" } })).toStrictEqual([]);
    expect(listFor("eu-job-safety", { place: { country: "IT" } })).toStrictEqual(["hours"]);
  });

  it("takes the hours from the course where its lessons are on a screen", () => {
    expect(listFor("br-protective-equipment", BRAZIL, true)).toStrictEqual([
      "instructorQualifications",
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
