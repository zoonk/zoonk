import { type BrandAcademyCourse } from "@zoonk/ai/tasks/brands/write-brand-academy";
import { describe, expect, it } from "vitest";
import { keepAcademyClaims, keepCheckedCourses } from "./keep-academy-claims";

function draft(title: string, quote: string): BrandAcademyCourse {
  return {
    lessons: [{ does: { part: "Logs the climb", quote }, title: "Log your climb" }],
    line: `${title}, as drafted.`,
    picture: "a bike",
    product: "Model 3",
    question: null,
    title,
  };
}

describe(keepAcademyClaims, () => {
  it("keeps only what the company published, with the page or file that says it", () => {
    const { shelves } = keepAcademyClaims({
      academy: {
        customers: [],
        example: "",
        howTo: [],
        operated: ["Model 3"],
        promise: "",
        shelves: [
          {
            courses: [
              draft("Climb", "logs every ride"),
              draft("Brake", "stops in the rain"),
              draft("Fly", "takes off on its own"),
            ],
            for: "Riders",
          },
        ],
      },
      sources: [
        { sourceId: "website", text: "The Model 3 logs every ride and shows your climbs." },
        { sourceId: "manual", text: "It stops\nin the rain, too." },
      ],
    });

    expect(
      shelves[0]?.courses.map(({ lessons }) => lessons[0]?.does?.sourceId ?? null),
    ).toStrictEqual(["website", "manual", null]);
  });
});

describe(keepCheckedCourses, () => {
  it("shows no line that failed its check, and the corrected words of one that needed them", () => {
    const courses = ["Kept", "Fixed", "Dropped", "Never checked"].map((title) => ({
      ...draft(title, ""),
      lessons: [],
    }));

    const kept = keepCheckedCourses({
      courses,
      verdicts: [
        { line: "", number: 1, verdict: "keep", why: "" },
        { line: "Now it's true.", number: 2, verdict: "fix", why: "Claims too much" },
        { line: "", number: 3, verdict: "drop", why: "Unsafe" },
      ],
    });

    expect(kept.map(({ line }) => line)).toStrictEqual(["Kept, as drafted.", "Now it's true."]);
  });
});
