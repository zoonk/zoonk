import { describe, expect, it } from "vitest";
import { findStuck } from "./find-stuck";

const DISCOUNT = "discount";
const AREA = "area";

const answered = ({
  personId,
  picked,
  questionKey = DISCOUNT,
  try: nth = 1,
}: {
  personId: string;
  picked: string | null;
  questionKey?: string;
  try?: number;
}) => ({
  answers: [
    {
      answer: {
        durationMs: null,
        given: null,
        picked,
        score: null,
        teaches: true,
        usedHelp: false,
      },
      questionKey,
      verdict: "wrong" as const,
    },
  ],
  personId,
  try: nth,
});

describe(findStuck, () => {
  it("says what several answered instead, the most common first, and who", () => {
    const stuck = findStuck({
      texts: new Map([
        [AREA, "What's the area?"],
        [DISCOUNT, "How much is it now?"],
      ]),
      works: [
        answered({ personId: "nina", picked: "R$ 100" }),
        answered({ personId: "otavio", picked: "R$ 20" }),
        answered({ personId: "rute", picked: "R$ 20" }),
        // Only one of them missed this, which is theirs and not the class's.
        answered({ personId: "miguel", picked: "12", questionKey: AREA }),
        // A second try is their own business.
        answered({ personId: "miguel", picked: "R$ 55", try: 2 }),
      ],
    });

    expect(stuck).toStrictEqual([
      {
        id: DISCOUNT,
        said: [
          { personIds: ["otavio", "rute"], text: "R$ 20" },
          { personIds: ["nina"], text: "R$ 100" },
        ],
        text: "How much is it now?",
      },
    ]);
  });
});
