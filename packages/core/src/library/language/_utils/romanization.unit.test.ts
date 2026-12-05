import { describe, expect, it } from "vitest";
import { isRomanizationOf, scriptProblem, toStoredRomanization } from "./romanization";

describe(isRomanizationOf, () => {
  it("keeps a romanization only for text in another script", () => {
    expect(isRomanizationOf({ romanization: "čaj", text: "чај" })).toBe(true);
    expect(isRomanizationOf({ romanization: "čaj", text: "čaj" })).toBe(false);
    expect(isRomanizationOf({ romanization: "T shatsu", text: "Tシャツ" })).toBe(true);
  });

  it("refuses a romanization that isn't Latin letters", () => {
    expect(isRomanizationOf({ romanization: "茶", text: "茶" })).toBe(false);
    expect(isRomanizationOf({ romanization: "!!!", text: "茶" })).toBe(false);
  });
});

describe(scriptProblem, () => {
  it("refuses a Latin word in Serbian", () => {
    expect(scriptProblem({ language: "sr", texts: ["Добар дан", "hvala"] })).toContain('"hvala"');
  });

  it("allows emails, links and acronyms in capitals", () => {
    expect(
      scriptProblem({
        language: "sr",
        texts: ["Пошаљи SMS на ana@primer.rs", "Отвори www.primer.rs", "Купи USB кабл"],
      }),
    ).toBeNull();
  });

  it("refuses two different tiles that read the same in Latin", () => {
    expect(
      scriptProblem({ language: "sr", texts: [], tiles: ["Ово", "је", "инјекција", "ињекција"] }),
    ).toContain('"инјекција" and "ињекција"');
  });

  it("allows the same tile twice", () => {
    expect(
      scriptProblem({ language: "sr", texts: [], tiles: ["То", "је", "чај", "и", "то", "је"] }),
    ).toBeNull();
  });

  it("checks nothing for a language written in one script", () => {
    expect(scriptProblem({ language: "ru", texts: ["Привет, hello"] })).toBeNull();
  });
});

describe(toStoredRomanization, () => {
  it("writes Serbian romanization by converting the text, whatever was sent", () => {
    expect(toStoredRomanization({ language: "sr", romanization: "caj", text: "Њујорк" })).toBe(
      "Njujork",
    );

    expect(toStoredRomanization({ language: "sr", romanization: null, text: "чај" })).toBe("čaj");
  });

  it("stores none for Serbian text with nothing to convert", () => {
    expect(toStoredRomanization({ language: "sr", romanization: "12", text: "12" })).toBeNull();
  });

  it("keeps the romanization written for other languages", () => {
    expect(toStoredRomanization({ language: "ja", romanization: "ocha", text: "お茶" })).toBe(
      "ocha",
    );
  });
});
