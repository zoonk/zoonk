import { describe, expect, it } from "vitest";
import { findLessonPhrases } from "./lesson-phrases";

describe(findLessonPhrases, () => {
  it.each([
    ["ja", "このレッスンでは、光合成の仕組みを学びます。", "このレッスンで"],
    ["tr", "Bu derste fotosentezi öğreneceksin.", "bu derste"],
  ])("finds %s lesson framing", (language, text, phrase) => {
    expect(findLessonPhrases({ language, text }).framing).toStrictEqual([phrase]);
  });

  it.each([["ko", "선생님이 레슨에서 배운 내용을 정리해요. 여기서 주목할 점은 분모예요."]])(
    "leaves ordinary %s teaching alone",
    (language, text) => {
      expect(findLessonPhrases({ language, text })).toStrictEqual({ filler: [], framing: [] });
    },
  );

  it("finds Japanese filler written without spaces", () => {
    expect(
      findLessonPhrases({ language: "ja", text: "言うまでもなく、植物は光を使います。" }).filler,
    ).toStrictEqual(["言うまでもなく"]);
  });
});
