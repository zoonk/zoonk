import { describe, expect, it } from "vitest";
import { readDuolingo } from "./duolingo";

describe(readDuolingo, () => {
  it.each([
    ["Full name,Username,Email,Classroom,Language,Total XP,Time Spent Learning,Other,Lessons"],
    [
      "Lessons,Practice,Level Review,Other,Stories,Time Spent Learning,Language,Classroom,Full name",
    ],
    [
      "Classroom,Full name,Username,Other,Lessons,Practice,Match Madness,Level Review,Writing,Stories,Language,Time Spent Learning",
    ],
  ])("takes only names, class and a weekly suggestion from %s", (headings) => {
    const fields = headings.split(",");

    const entries = ["0h 0m", "1h 0m", "7h 0m"].map((time, index) => {
      const row: Record<string, string> = {
        Classroom: "Spanish 1",
        "Full name": `Student ${index}`,
        Language: "Spanish",
        "Time Spent Learning": time,
      };

      return fields.map((field) => row[field] ?? "discarded");
    });

    const result = readDuolingo([{ name: "discarded", rows: [fields, ...entries] }], 2);

    expect(result?.classes).toStrictEqual([
      { minutes: 30, name: "Spanish 1", targetLanguage: "es" },
    ]);

    expect(JSON.stringify(result)).not.toContain("discarded");
  });

  it("keeps only possible weekly goals until a teacher chooses the report period", () => {
    const rows = [
      ["Full name", "Classroom", "Username", "Language", "Time Spent Learning"],
      ["Lee", "Red", "account", "Spanish", "1h 0m"],
      ["Dan", "Blue", "account", "French", ""],
    ];

    const result = readDuolingo([{ name: null, rows }], 0);

    expect(result?.classes).toStrictEqual([
      {
        minutes: 20,
        name: "Red",
        suggestions: { month: 20, week: 30, year: 10 },
        targetLanguage: "es",
      },
      { minutes: 20, name: "Blue", targetLanguage: "fr" },
    ]);

    expect(JSON.stringify(result)).not.toMatch(/account|1h 0m/u);
  });

  it("asks for one language instead of guessing in a mixed class across files", () => {
    const sheets = ["Spanish", "French"].map((language) => ({
      name: null,
      rows: [
        ["Full name", "Classroom", "Username", "Language"],
        ["", "Class 1", "hidden", language],
      ],
    }));

    expect(readDuolingo(sheets, 1)?.classes).toStrictEqual([
      { minutes: 20, name: "Class 1", targetLanguage: null },
    ]);

    expect(
      readDuolingo([{ name: null, rows: [["Full name", "Classroom", "Language"]] }], 1),
    ).toBeNull();
  });
});
