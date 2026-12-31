import { describe, expect, it } from "vitest";
import { replyTurn } from "../../preview/preview-replies";
import { type LessonStepResult } from "../lesson-player-types";
import { getSentReply } from "./sent-replies";

const conversation = {
  language: "en",
  partner: "Ticket clerk",
  targetLanguage: "it",
  turns: [
    {
      cue: "Ask for a one-way ticket and say thanks.",
      distractors: ["ritorno"],
      explanation: "Solo andata is a one-way ticket.",
      sentence: "Solo andata, grazie.",
      them: { text: "Vuole anche il ritorno?", translation: "Do you want a return too?" },
      translation: "One way, thank you.",
    },
  ],
};

const RIGHT = { isCorrect: true } as LessonStepResult;

describe(getSentReply, () => {
  it("shows the tiles of another reply the server accepted", () => {
    const step = replyTurn({ conversation, id: "turn", index: 0 });

    expect(
      getSentReply({
        answer: { arrangedWords: ["grazie.", "Solo", "andata,"], kind: "reply" },
        result: RIGHT,
        step,
      }),
    ).toStrictEqual({ romanization: null, text: "grazie solo andata" });
  });

  it("writes the lesson's own reply as the lesson writes it", () => {
    const step = replyTurn({ conversation, id: "turn", index: 0 });

    expect(
      getSentReply({
        answer: { arrangedWords: ["Solo", "andata,", "grazie."], kind: "reply" },
        result: RIGHT,
        step,
      }),
    ).toStrictEqual({ romanization: null, text: "Solo andata, grazie." });
  });
});
