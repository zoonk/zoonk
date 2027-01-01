import { describe, expect, it } from "vitest";
import { hadAddress, toLessonAddresses } from "./lesson-addresses";

const OLDER = { id: "0197a000-0000-7000-8000-0000aaaa1111", slug: "set-it-up" };
const NEWER = { id: "0197b000-0000-7000-8000-0000bbbb2222", slug: "set-it-up" };

describe(toLessonAddresses, () => {
  it("gives two lessons of one name their own addresses, the same ones in any order", () => {
    const either = [toLessonAddresses([OLDER, NEWER]), toLessonAddresses([NEWER, OLDER])];

    expect(either.map((addresses) => addresses.get(OLDER.id))).toStrictEqual([
      "set-it-up",
      "set-it-up",
    ]);

    expect(either.map((addresses) => addresses.get(NEWER.id))).toStrictEqual([
      "set-it-up-bbbb2222",
      "set-it-up-bbbb2222",
    ]);
  });

  it("still knows a lesson by the address it had beside another of its name", () => {
    const long = toLessonAddresses([OLDER, NEWER]).get(NEWER.id) ?? "";

    expect(toLessonAddresses([NEWER]).get(NEWER.id)).toBe("set-it-up");
    expect([OLDER, NEWER].map((lesson) => hadAddress(lesson, long))).toStrictEqual([false, true]);
  });
});
