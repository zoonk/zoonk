import { describe, expect, it } from "vitest";
import { nameClassmates } from "./shown-name";

const student = (givenName: string, familyName: string | null, number: number | null = null) => ({
  calledName: null,
  familyName,
  givenName,
  number,
});

const name = (...students: ReturnType<typeof student>[]) => {
  const nameOf = nameClassmates(students);
  return students.map((one) => [nameOf(one).short, nameOf(one).kept]);
};

describe(nameClassmates, () => {
  it("never gives two children of a class one name to pick, and keeps no family name on a phone", () => {
    expect(
      name(
        student("Ben", "Adler", 1),
        student("Ava", "Ross", 2),
        student("Ava", "Miles", 3),
        student("ava", "Moss", 4),
      ),
    ).toStrictEqual([
      ["Ben", "Ben"],
      ["Ava R.", "Ava R."],
      ["Ava Miles", "Ava M. · 3"],
      ["ava Moss", "ava M. · 4"],
    ]);

    expect(name(student("Ana", "Reis", 7), student("Ana", "Reis", 8))).toStrictEqual([
      ["Ana Reis · 7", "Ana R. · 7"],
      ["Ana Reis · 8", "Ana R. · 8"],
    ]);
  });
});
