import { type MemoryFactView } from "@zoonk/core/memory/memory-contract";
import { type ProfileQuestionsView } from "@zoonk/core/profile/questions/profile-question-contract";
import { describe, expect, it } from "vitest";
import { ABOUT_YOU_GROUPS, findAboutYouNotes } from "./about-you-order";

function question(
  id: ProfileQuestionsView["questions"][number]["id"],
  text = "",
): ProfileQuestionsView["questions"][number] {
  return {
    id,
    options: [],
    saved: { picks: [], studies: [], text },
    status: "answered",
    version: 1,
  };
}

function fact(id: string, source: MemoryFactView["source"]): MemoryFactView {
  return {
    category: "background",
    confidence: null,
    createdAt: new Date(0),
    expiresAt: null,
    id,
    origin: "said",
    sensitive: false,
    source,
    statement: id,
    updatedAt: new Date(0),
  };
}

describe(findAboutYouNotes, () => {
  it("lists every remembered fact the learner can't see and change on a question's row", () => {
    const view = { memoryEnabled: true, questions: [question("work", "Nurse"), question("play")] };

    const notes = findAboutYouNotes({
      facts: [
        fact("shown on its row", { id: "work", kind: "profile" }),
        fact("reworded, so its row is empty", { id: "play", kind: "profile" }),
        fact("from a chat", { id: null, kind: "chat" }),
        fact("no source", null),
      ],
      view,
    });

    expect(notes.map((note) => note.id)).toStrictEqual([
      "reworded, so its row is empty",
      "from a chat",
      "no source",
    ]);
  });

  it("gives every kind of memory a place on the page", () => {
    expect(ABOUT_YOU_GROUPS.flatMap((group) => group.notes).toSorted()).toStrictEqual([
      "background",
      "context",
      "goals",
      "learning",
      "preferences",
      "routine",
    ]);
  });
});
