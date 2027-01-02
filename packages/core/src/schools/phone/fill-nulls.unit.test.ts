import { describe, expect, it } from "vitest";
import { z } from "zod";
import { fillNulls } from "./fill-nulls";

const answer = z.strictObject({
  choice: z.string().nullable(),
  id: z.string(),
  words: z.string().nullable(),
});

describe("what a phone sends without the fields that have no value", () => {
  it("counts a missing field as null only where null is taken", () => {
    expect(fillNulls(answer, { choice: "yes", id: "1" })).toStrictEqual({
      choice: "yes",
      id: "1",
      words: null,
    });

    // Refused as it came, since filling the rest wouldn't make it whole.
    expect(fillNulls(answer, { choice: "yes" })).toStrictEqual({ choice: "yes" });
    expect(fillNulls(answer, { id: 1 })).toStrictEqual({ id: 1 });
    expect(fillNulls(answer, "words")).toBe("words");
  });

  it("fills whatever kind of value could have been there", () => {
    const measured = z.strictObject({
      by: z.enum(["marks", "days"]).nullable(),
      due: z.strictObject({ on: z.string() }).nullable(),
      to: z.union([z.literal("all"), z.strictObject({ id: z.string() })]).nullable(),
    });

    expect(fillNulls(measured, {})).toStrictEqual({ by: null, due: null, to: null });
  });

  it("finds them inside lists and in whichever shape was sent", () => {
    const work = z.strictObject({
      asked: z.discriminatedUnion("kind", [
        z.strictObject({ adultId: z.string(), kind: z.literal("remove") }),
        z.strictObject({ kind: z.literal("add"), until: z.string().nullable() }),
      ]),
      points: z.array(z.strictObject({ key: z.string(), level: z.number().nullable() })),
    });

    expect(
      fillNulls(work, { asked: { kind: "add" }, points: [{ key: "a", level: 2 }, { key: "b" }] }),
    ).toStrictEqual({
      asked: { kind: "add", until: null },
      points: [
        { key: "a", level: 2 },
        { key: "b", level: null },
      ],
    });
  });
});
