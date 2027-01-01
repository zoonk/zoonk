import { describe, expect, it } from "vitest";
import { findPlace } from "../places/find-place";
import { BRAZIL, ENGLAND, MEXICO, TURKEY, UNITED_STATES } from "./_test-utils/ugly-files";
import { keepNeeded } from "./keep-needed";
import { NO_ANSWERS } from "./list-contract";
import { namePractice } from "./practice-names";
import { readList } from "./read-list";
import { understandList } from "./understand-list";

const today = "2026-12-23";

const FILES = [
  { code: "US-OR", file: UNITED_STATES },
  { code: "BR", file: BRAZIL },
  { code: "MX", file: MEXICO },
  { code: "GB", file: ENGLAND },
  { code: "TR", file: TURKEY },
];

async function keep({
  code,
  file,
  keepsRecords,
}: (typeof FILES)[number] & { keepsRecords: boolean }) {
  const place = findPlace({ code });
  const read = await readList(file);

  if (read.status !== "read") {
    throw new Error(`The list is ${read.status}`);
  }

  const kept = keepNeeded({
    chosen: {},
    keepsEmails: false,
    keepsRecords,
    place,
    sheets: read.sheets,
  });

  const understand = (sheets: typeof read.sheets) =>
    understandList({ answers: NO_ANSWERS, place, sheets, today });

  return { after: understand(kept.sheets), before: understand(read.sheets), kept };
}

describe("what a school's list keeps", () => {
  it.each(FILES)("is all we use in $code once the school is confirmed", async (one) => {
    const { after, before, kept } = await keep({ ...one, keepsRecords: true });

    expect({ ...after, leftOut: kept.leftOut }).toStrictEqual(before);
  });

  it("holds nothing nobody asked for", async () => {
    const brazil = await keep({ code: "BR", file: BRAZIL, keepsRecords: true });

    expect(JSON.stringify(brazil.kept.sheets)).not.toMatch(/Católica|RELAÇÃO DE ALUNOS|ninguém/u);
  });

  it.each(FILES)("is first names and classes in $code until then", async (one) => {
    const { after, before, kept } = await keep({ ...one, keepsRecords: false });

    const text = JSON.stringify(kept.sheets.slice(0, 2));

    const secrets = [
      ...before.students.flatMap(({ birthDate, familyName, numbers }) => [
        birthDate,
        familyName,
        ...numbers.map(({ value }) => value),
      ]),
      ...before.adults.flatMap(({ contacts, familyName, givenName }) => [
        `${givenName} ${familyName}`,
        ...contacts.map(({ address }) => address.slice(-4)),
      ]),
    ].filter(Boolean);

    expect(secrets.length).toBeGreaterThan(3);

    expect(
      secrets.filter((secret) => text.toLowerCase().includes(String(secret).toLowerCase())),
    ).toStrictEqual([]);

    expect(after.adults).toStrictEqual([]);

    expect(after.students.map(({ classKeys, givenName }) => [givenName, classKeys])).toStrictEqual(
      expect.arrayContaining(
        before.students.map(({ classKeys, givenName }) => [givenName, classKeys]),
      ),
    );
  });

  it("tells two of a class apart by an initial, and names them the same from the whole list", () => {
    const students = [
      { classKeys: ["6 a"], familyName: "Lima", givenName: "Ana" },
      { classKeys: ["6 a"], familyName: "Souza", givenName: "Ana" },
      { classKeys: ["6 a"], familyName: "Silva", givenName: "Ana" },
      { classKeys: ["6 b"], familyName: "Lima", givenName: "Ana" },
      { classKeys: ["6 a"], familyName: null, givenName: "Bia" },
    ];

    expect(namePractice(students)).toStrictEqual(["Ana L.", "Ana S.", "Ana S. 2", "Ana", "Bia"]);
  });
});
