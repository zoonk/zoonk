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
    ["서울에서 만나요", "서울", true],
    ["서울역입니다", "서울", false],
    ["눈은 차갑습니다", "눈", true],
    ["눈물입니다", "눈", false],
    ["月がきれいです", "月", true],
    ["月曜日です", "月", false],
    ["スイスです", "イス", false],
    ["答えはdnaです", "dna", true],
    ["it is 1.5", "1", false],
    ["it is -3", "3", false],
    ["anything", "", false],
  ])("reads whether %j says %j", (text, phrase, says) => {
    expect(saysPhrase({ phrase, text })).toBe(says);
  });
});
