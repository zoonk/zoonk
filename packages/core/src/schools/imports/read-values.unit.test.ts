import { describe, expect, it } from "vitest";
import { findPlace } from "../places/find-place";
import { listGradeNames } from "../places/read-grades";
import { readClassName } from "./read-class-name";
import { readEmails, readPhones, showAddress } from "./read-contacts";
import { findDayOrder, getUsualDayOrder, readBirthDate } from "./read-dates";
import { readPersonName } from "./read-person-name";
import { hasLostLetter, repairText } from "./repair-text";

const today = "2026-12-23";

function name(text: string, options: { familyFirst?: boolean; language?: string } = {}) {
  const read = readPersonName({ language: "pt", text, ...options });
  return read && [read.givenName, read.familyName, read.calledName];
}

describe("a name", () => {
  it.each([
    ["SILVA, Ana B.", {}, ["Ana B.", "Silva", null]],
    ["3. MARIA DOS SANTOS", {}, ["Maria", "dos Santos", null]],
    ["Smith, Robert (Bobby)", { language: "en" }, ["Robert", "Smith", "Bobby"]],
    ["O'BRIEN-MCKAY, SEAN", { language: "en" }, ["Sean", "O'Brien-McKay", null]],
    ["John Carter Jr.", { language: "en" }, ["John", "Carter Jr.", null]],
    ["Ana María López Ramírez", { language: "es" }, ["Ana María", "López Ramírez", null]],
    [
      "DE LA CRUZ HERNÁNDEZ MARÍA JOSÉ",
      { familyFirst: true, language: "es" },
      ["María José", "de la Cruz Hernández", null],
    ],
    ["IŞIK, İPEK", { language: "tr" }, ["İpek", "Işık", null]],
    ["山田 花子", { language: "ja" }, ["花子", "山田", null]],
    ["Ana", {}, ["Ana", null, null]],
    ["7", {}, null],
  ])("%s", (text, options, expected) => {
    expect(name(text, options)).toStrictEqual(expected);
  });

  it("keeps two given names together when the list has the second one as a first name", () => {
    expect(
      readPersonName({
        firstNames: new Set(["eduarda", "maria"]),
        language: "pt",
        text: "Maria Eduarda dos Santos Albuquerque",
      }),
    ).toMatchObject({ familyName: "dos Santos Albuquerque", givenName: "Maria Eduarda" });
  });
});

describe("a birth date", () => {
  it.each([
    ["09/03/2014", "dmy", "2014-03-09"],
    ["09/03/2014", "mdy", "2014-09-03"],
    ["25/03/2014", "mdy", "2014-03-25"],
    ["9.3.14", "dmy", "2014-03-09"],
    ["2014-03-09", "mdy", "2014-03-09"],
    ["2014-03-09T00:00:00", "mdy", "2014-03-09"],
    ["9-Mar-14", "mdy", "2014-03-09"],
    ["9 de março de 2014", "dmy", "2014-03-09"],
    ["Mar 9, 2014", "mdy", "2014-03-09"],
    ["12/05/74", "dmy", "1974-05-12"],
    ["20140309", "dmy", "2014-03-09"],
    ["31/02/2014", "dmy", null],
    ["09/03/2027", "dmy", null],
    ["09/03/2014", "mixed", null],
    ["09/09/2014", "mixed", "2014-09-09"],
    ["yes", "dmy", null],
  ] as const)("%s read as %s", (text, order, expected) => {
    expect(readBirthDate({ order, text, today })).toBe(expected);
  });

  it("follows the column before the country", () => {
    expect(getUsualDayOrder({ country: "US-OR", language: "en" })).toBe("mdy");
    expect(getUsualDayOrder({ country: "GB", language: "en" })).toBe("dmy");
    expect(findDayOrder(["03/04/2014", "25/04/2014"], "mdy")).toBe("dmy");
    expect(findDayOrder(["03/04/2014"], "mdy")).toBe("mdy");
    expect(findDayOrder(["25/04/2014", "04/25/2014"], "dmy")).toBe("mixed");
  });
});

describe("phones and addresses", () => {
  it("reads two phones in one cell, and says which it can't", () => {
    expect(
      readPhones({ place: "MX", text: "55 1234 5678 / 55 8765 4321 ext 3, 4321-987" }),
    ).toStrictEqual({
      contacts: [
        { address: "+525512345678", channel: "text" },
        { address: "+525587654321", channel: "text" },
      ],
      unread: ["4321-987"],
    });

    expect(
      readPhones({ place: "GB", text: "0113 496 0123 or 07400 123456" }).contacts,
    ).toStrictEqual([
      { address: "+441134960123", channel: "call" },
      { address: "+447400123456", channel: "text" },
    ]);
  });

  it.each([
    ["o'brien@example.com", ["o'brien@example.com"]],
    ["'ana@example.com', mailto:bia@example.com.", ["ana@example.com", "bia@example.com"]],
    ["ana@@example.com / ana@example", []],
  ])("reads whole addresses only in %s", (text, addresses) => {
    expect(readEmails(text).map(({ address }) => address)).toStrictEqual(addresses);
  });

  it("reads addresses among other words", () => {
    expect(readEmails("Ana <Ana.Lima@example.com>; ana.lima@example.com")).toStrictEqual([
      { address: "ana.lima@example.com", channel: "email" },
    ]);
  });
});

describe("a class", () => {
  const brazil = listGradeNames(findPlace({ code: "BR" }).stages);
  const anywhere = listGradeNames(findPlace({ code: "GB" }).stages);

  it.each([
    ["6A", "", ["6"], "6 a", null],
    ["6º a", "", ["6"], "6 a", null],
    ["6º ano", "", ["6"], "6", null],
    ["6º ANO A - MATUTINO", "", ["6"], "6 a", "morning"],
    ["Turma: 6º A (Tarde)", "", ["6"], "6 a", "afternoon"],
    ["A", "6º ano", ["6"], "6 a", null],
    ["", "6º ano", ["6"], "6", null],
    ["1ª série B do EM", "", ["EM1"], "EM1 b do em", null],
    ["Girassol", "", [], "girassol", null],
    ["Multi", "4º e 5º ano", ["4", "5"], "multi", null],
  ])("%s with %s", (text, gradeText, gradeKeys, key, shift) => {
    expect(readClassName({ gradeText, grades: brazil, text })).toMatchObject({
      gradeKeys,
      key,
      shift,
    });
  });

  it("names a class after its grade when the list only gives a letter", () => {
    expect(readClassName({ gradeText: "6º ano", grades: brazil, text: "A" })?.name).toBe("6A");

    expect(readClassName({ gradeText: "", grades: brazil, text: "6º ano A" })?.name).toBe(
      "6º ano A",
    );
  });

  it("finds the grade in front of a class's own name", () => {
    expect(readClassName({ gradeText: "", grades: anywhere, text: "3 Oak" })).toMatchObject({
      gradeKeys: ["3"],
      key: "3 oak",
    });
  });
});

describe("text Excel broke", () => {
  it("gets its accents back, and knows when a letter is gone", () => {
    expect(repairText("JosÃ© ConceiÃ§Ã£o")).toBe("José Conceição");
    expect(repairText("SÃO JOÃO")).toBe("SÃO JOÃO");
    expect(hasLostLetter("Jo?o")).toBe(true);
    expect(hasLostLetter("Ana?")).toBe(false);
  });
});

describe(showAddress, () => {
  it.each([
    ["+15035550123", "US-OR", "(503) 555-0123"],
    ["+5511987654321", "BR-SP", "(11) 98765-4321"],
    ["+5511987654321", "US", "+55 11 98765 4321"],
    ["ana@example.com", "US", "ana@example.com"],
  ])("writes %s in %s as people there do", (address, place, shown) => {
    expect(showAddress({ address, place })).toBe(shown);
  });
});
