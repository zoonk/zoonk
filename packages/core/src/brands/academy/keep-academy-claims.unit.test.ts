import {
  type BrandAcademy,
  type BrandAcademyCourse,
} from "@zoonk/ai/tasks/brands/write-brand-academy";
import { describe, expect, it } from "vitest";
import { keepAcademyClaims } from "./keep-academy-claims";

const PAGES = "The Model 3 logs every ride and shows your climbs.";

function draft(title: string, quote: string): BrandAcademyCourse {
  return {
    lessons: [{ does: { part: "Logs the climb", quote }, title: "Log your climb" }],
    line: `${title}, as drafted.`,
    picture: "a bike",
    product: "Model 3",
    title,
  };
}

function academy(courses: BrandAcademyCourse[]): BrandAcademy {
  return {
    customers: [],
    example: "",
    howTo: [],
    operated: ["Model 3"],
    promise: "",
    shelves: [{ courses, for: "Riders" }],
  };
}

describe(keepAcademyClaims, () => {
  it("shows no line that failed its check, and the corrected words of one that needed them", () => {
    const { shelves } = keepAcademyClaims({
      academy: academy([
        draft("Kept", "logs every ride"),
        draft("Fixed", "logs every ride"),
        draft("Dropped", "logs every ride"),
        draft("Never checked", "logs every ride"),
      ]),
      pages: PAGES,
      verdicts: [
        { line: "", number: 1, verdict: "keep", why: "" },
        { line: "Now it's true.", number: 2, verdict: "fix", why: "Claims too much" },
        { line: "", number: 3, verdict: "drop", why: "Unsafe" },
      ],
    });

    expect(shelves[0]?.courses.map(({ line }) => line)).toStrictEqual([
      "Kept, as drafted.",
      "Now it's true.",
    ]);
  });

  it("never says the product does what its website doesn't", () => {
    const { shelves } = keepAcademyClaims({
      academy: academy([draft("Climb", "logs every ride"), draft("Fly", "takes off on its own")]),
      pages: PAGES,
      verdicts: [1, 2].map((number) => ({ line: "", number, verdict: "keep" as const, why: "" })),
    });

    expect(shelves[0]?.courses.map(({ lessons }) => lessons[0]?.does?.quote ?? null)).toStrictEqual(
      ["logs every ride", null],
    );
  });
});
