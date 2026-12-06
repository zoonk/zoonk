import { describe, expect, it } from "vitest";
import { getTemplateRomanization } from "./template-romanization";

describe(getTemplateRomanization, () => {
  it("replaces answer surrounded by spaces", () => {
    expect(getTemplateRomanization({ answer: "o", sentence: "okane o onegai shimasu." })).toBe(
      "okane ____ onegai shimasu.",
    );
  });

  it("replaces answer at the start of the sentence", () => {
    expect(getTemplateRomanization({ answer: "o", sentence: "o okane onegai shimasu." })).toBe(
      "____ okane onegai shimasu.",
    );
  });

  it("replaces answer followed by a comma", () => {
    expect(getTemplateRomanization({ answer: "o", sentence: "o, sore wa ii desu." })).toBe(
      "____, sore wa ii desu.",
    );
  });

  it("replaces only the first standalone occurrence", () => {
    expect(getTemplateRomanization({ answer: "o", sentence: "o o shimasu" })).toBe(
      "____ o shimasu",
    );
  });

  it("handles answer containing regex metacharacters", () => {
    expect(getTemplateRomanization({ answer: "(world)", sentence: "say hello (world) now" })).toBe(
      "say hello ____ now",
    );
  });

  it("returns sentence unchanged when answer is not a standalone word", () => {
    expect(getTemplateRomanization({ answer: "o", sentence: "okane onegai shimasu" })).toBe(
      "okane onegai shimasu",
    );
  });

  it("handles accented characters in romanization", () => {
    expect(getTemplateRomanization({ answer: "ōkii", sentence: "tōkyō wa ōkii desu." })).toBe(
      "tōkyō wa ____ desu.",
    );
  });

  it("handles case differences between answer and sentence", () => {
    expect(
      getTemplateRomanization({
        answer: "ohayō gozaimasu",
        sentence: 'Asa hachi-ji desu. "Ohayō gozaimasu."',
      }),
    ).toBe('Asa hachi-ji desu. "____."');
  });
});
