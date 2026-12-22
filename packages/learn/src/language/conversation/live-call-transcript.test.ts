import {
  MAX_CONVERSATION_TURNS,
  MAX_CONVERSATION_TURN_LENGTH,
} from "@zoonk/core/language/conversations/conversation-turn-limits";
import { describe, expect, it } from "vitest";
import {
  type TranscriptTurn,
  addTypedReply,
  addWords,
  toConversationTurns,
} from "./live-call-transcript";

const words = (
  speaker: "character" | "learner",
  startMs: number | null,
  text: string,
  id = "a",
) => ({ id: `${speaker}-${id}`, speaker, startMs, text });

describe(addWords, () => {
  it("joins what a speaker said until the other one talks", () => {
    const said = [
      words("character", 0, "Hi! Are you"),
      words("character", 900, " calling about the flat?"),
      words("learner", 3000, "Yes, is it"),
      words("learner", 4000, " still available?"),
      words("character", 6000, "It is."),
    ].reduce<TranscriptTurn[]>((turns, next) => addWords(turns, next), []);

    expect(toConversationTurns(said)).toStrictEqual([
      { speaker: "character", text: "Hi! Are you calling about the flat?" },
      { speaker: "learner", text: "Yes, is it still available?" },
      { speaker: "character", text: "It is." },
    ]);
  });

  it("puts late words where they were said, even inside what a speaker already said", () => {
    const said = [
      words("learner", 0, "I"),
      words("learner", 900, " Yes."),
      words("character", 500, "Really?"),
      words("learner", 100, " like it."),
    ].reduce<TranscriptTurn[]>((turns, next) => addWords(turns, next), []);

    expect(toConversationTurns(said)).toStrictEqual([
      { speaker: "learner", text: "I like it." },
      { speaker: "character", text: "Really?" },
      { speaker: "learner", text: "Yes." },
    ]);
  });

  it("parts two stretches of one speaker with a space, unless they bring their own", () => {
    const said = [
      words("character", null, "It's still available."),
      words("character", null, "Are you there?", "b"),
      words("character", null, " $2,", "c"),
      words("character", null, "400", "c"),
    ].reduce<TranscriptTurn[]>((turns, next) => addWords(turns, next), []);

    expect(toConversationTurns(said)).toStrictEqual([
      { speaker: "character", text: "It's still available. Are you there? $2,400" },
    ]);
  });

  it("keeps a typed reply apart from the words around it, and never puts late ones before it", () => {
    const typed = addTypedReply(
      [words("learner", 5000, "Hello?")].reduce<TranscriptTurn[]>(
        (turns, next) => addWords(turns, next),
        [],
      ),
      "Saturday?",
    );

    const turns = addWords(typed, words("learner", 4000, "And the deposit?"));

    expect(toConversationTurns(turns)).toStrictEqual([
      { speaker: "learner", text: "Hello?" },
      { speaker: "learner", text: "Saturday?" },
      { speaker: "learner", text: "And the deposit?" },
    ]);
  });
});

describe(toConversationTurns, () => {
  it("drops empty turns and keeps the newest turns within the limits", () => {
    const turns = [
      ...Array.from({ length: MAX_CONVERSATION_TURNS + 10 }, (_, index) =>
        addTypedReply([], `${index} ${"x".repeat(MAX_CONVERSATION_TURN_LENGTH)}`),
      ).flat(),
      ...addTypedReply([], "   "),
    ];

    const saved = toConversationTurns(turns);
    const indexes = saved.map((turn) => turn.text.split(" ", 1)[0]);

    expect(saved).toHaveLength(MAX_CONVERSATION_TURNS);
    expect(saved[0]?.text).toHaveLength(MAX_CONVERSATION_TURN_LENGTH);
    expect([indexes.at(0), indexes.at(-1)]).toStrictEqual(["10", `${MAX_CONVERSATION_TURNS + 9}`]);
  });
});
