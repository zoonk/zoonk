import { describe, expect, it } from "vitest";
import { selectMistakesToPractice } from "./mistake-drills";

describe(selectMistakesToPractice, () => {
  it("keeps the oldest first, one per skill or call before the rest", () => {
    const picked = selectMistakesToPractice({
      limit: 3,
      mistakes: [
        { conversationId: null, id: "m1", skillId: "a" },
        { conversationId: null, id: "m2", skillId: "a" },
        { conversationId: "call", id: "m3", skillId: null },
        { conversationId: "call", id: "m3b", skillId: null },
        { conversationId: null, id: "m4", skillId: "c" },
        { conversationId: null, id: "m5", skillId: "d" },
      ],
    });

    expect(picked.map((mistake) => mistake.id)).toStrictEqual(["m1", "m3", "m4"]);
  });
});
