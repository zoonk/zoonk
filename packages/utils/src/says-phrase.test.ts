import { describe, expect, it } from "vitest";
import { saysPhrase } from "./says-phrase";

describe(saysPhrase, () => {
  it.each([
    ["brazil is in south america", "brazil", true],
    ["a brazilian city", "brazil", false],
    ["光合成によってつくられます", "光合成", true],
    ["ブラジルは南アメリカにあります", "ブラジル", true],
    ["정답은 서울입니다", "서울", true],
    ["남서울 역", "서울", false],
    ["anything", "", false],
  ])("reads whether %j says %j", (text, phrase, says) => {
    expect(saysPhrase({ phrase, text })).toBe(says);
  });
});
