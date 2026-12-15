import { describe, expect, it } from "vitest";
import { matchTypedAnswer, normalizeTypedAnswer } from "./typed-answer-match";

describe(normalizeTypedAnswer, () => {
  it("ignores case, spacing, quotes and sentence punctuation", () => {
    expect(normalizeTypedAnswer("  The   Mitochondria! ")).toBe("the mitochondria");
    expect(normalizeTypedAnswer("“Paris.”")).toBe("paris");
    expect(normalizeTypedAnswer("don’t")).toBe(normalizeTypedAnswer("don't"));
  });

  it("writes decimal commas as points and keeps numbers intact", () => {
    expect(normalizeTypedAnswer("1,5")).toBe("1.5");
    expect(normalizeTypedAnswer("3.14.")).toBe("3.14");
    expect(normalizeTypedAnswer("-2")).toBe("-2");
  });

  it("keeps hyphens and apostrophes inside words", () => {
    expect(normalizeTypedAnswer("well-known")).toBe("well-known");
    expect(normalizeTypedAnswer("l'heure")).toBe("l'heure");
    expect(normalizeTypedAnswer("a - b")).toBe("a b");
  });
});

function match(answer: string, accepted = "11,88%") {
  return matchTypedAnswer({ acceptedAnswers: [accepted], answer });
}

describe(matchTypedAnswer, () => {
  it("matches the same answer written differently without a model", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["Photosynthesis"], answer: "photosynthesis." }),
    ).toStrictEqual({ acceptedAnswer: "Photosynthesis", kind: "exact" });
  });

  it("compares numbers by value", () => {
    expect(matchTypedAnswer({ acceptedAnswers: ["0.5"], answer: "0,50" }).kind).toBe("exact");
    expect(matchTypedAnswer({ acceptedAnswers: ["0.5"], answer: ".5" }).kind).toBe("exact");
    expect(matchTypedAnswer({ acceptedAnswers: ["12"], answer: "13" }).kind).toBe("none");
  });

  it("keeps a number's sign, written with a minus sign or a hyphen", () => {
    expect(matchTypedAnswer({ acceptedAnswers: ["−3"], answer: "-3" }).kind).toBe("exact");
    expect(matchTypedAnswer({ acceptedAnswers: ["-3"], answer: "−3" }).kind).toBe("exact");
    expect(matchTypedAnswer({ acceptedAnswers: ["−3"], answer: "3" }).kind).toBe("none");
    expect(matchTypedAnswer({ acceptedAnswers: ["3"], answer: "−3" }).kind).toBe("none");
  });

  it("takes a number rounded to the places the learner typed, when it keeps two significant digits", () => {
    expect(match("12")).toStrictEqual({ acceptedAnswer: "11,88%", kind: "rounded" });

    expect(["12%", "11,9", "11.9 %"].map((answer) => match(answer).kind)).toStrictEqual([
      "rounded",
      "rounded",
      "rounded",
    ]);

    expect(["11", "13", "10", "11,8"].map((answer) => match(answer).kind)).toStrictEqual([
      "none",
      "none",
      "none",
      "none",
    ]);

    expect(match("0,4", "0,38").kind).toBe("none");
    expect(match("0", "0,4").kind).toBe("none");
  });

  it("keeps the precision of a typed decimal, including trailing zeroes", () => {
    expect(match("0,40", "0,398").kind).toBe("rounded");
    expect(match("0.400", "0.3998").kind).toBe("rounded");
    expect(match("0.400", "0.398").kind).toBe("none");
    expect(match("12.0", "11.88").kind).toBe("none");
  });

  it("never treats a different number as a typo", () => {
    expect(matchTypedAnswer({ acceptedAnswers: ["1985"], answer: "1986" }).kind).toBe("none");

    expect(matchTypedAnswer({ acceptedAnswers: ["year 1985"], answer: "year 1986" }).kind).toBe(
      "none",
    );
  });

  it("flags missing accents and small slips as typos", () => {
    expect(matchTypedAnswer({ acceptedAnswers: ["São Paulo"], answer: "Sao Paulo" }).kind).toBe(
      "typo",
    );

    expect(
      matchTypedAnswer({ acceptedAnswers: ["photosynthesis"], answer: "photosyntesis" }),
    ).toStrictEqual({ acceptedAnswer: "photosynthesis", kind: "typo" });

    expect(matchTypedAnswer({ acceptedAnswers: ["receive"], answer: "recieve" }).kind).toBe("typo");
  });

  it("allows no slip in short words, where one letter makes another word", () => {
    expect(matchTypedAnswer({ acceptedAnswers: ["cat"], answer: "car" }).kind).toBe("none");
  });

  it("does not stretch the typo allowance to different words", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["mitochondria"], answer: "chloroplast" }).kind,
    ).toBe("none");

    expect(matchTypedAnswer({ acceptedAnswers: ["automobile"], answer: "car" }).kind).toBe("none");
  });

  it.each([
    ["ışık", "Işık"],
    ["izmir", "İzmir"],
  ])("matches Turkish %j to %j in Turkish casing", (answer, accepted) => {
    expect(matchTypedAnswer({ acceptedAnswers: [accepted], answer })).toStrictEqual({
      acceptedAnswer: accepted,
      kind: "exact",
    });
  });

  it("keeps the Turkish dotless and dotted i apart", () => {
    expect(matchTypedAnswer({ acceptedAnswers: ["kır"], answer: "kir" }).kind).toBe("none");
  });

  it("prefers an exact match over a typo match", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["colour", "color"], answer: "color" }),
    ).toStrictEqual({ acceptedAnswer: "color", kind: "exact" });
  });

  it("returns no match for blank answers or when nothing is accepted", () => {
    expect(matchTypedAnswer({ acceptedAnswers: ["yes"], answer: " ?! " }).kind).toBe("none");
    expect(matchTypedAnswer({ acceptedAnswers: [], answer: "anything" }).kind).toBe("none");
  });
});

describe("matching Serbian typed in either script", () => {
  it("accepts Latin typing for a Cyrillic answer and Cyrillic typing for a Latin one", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["Добар дан"], answer: "dobar dan", language: "sr" }),
    ).toStrictEqual({ acceptedAnswer: "Добар дан", kind: "exact" });

    expect(
      matchTypedAnswer({ acceptedAnswers: ["injekcija"], answer: "инјекција", language: "sr" })
        .kind,
    ).toBe("exact");
  });

  it("never reads a Turkish dotless i into Serbian typed in Latin", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["Индија"], answer: "ındija", language: "sr" }).kind,
    ).not.toBe("exact");

    expect(
      matchTypedAnswer({ acceptedAnswers: ["Индија"], answer: "Indija", language: "sr" }).kind,
    ).toBe("exact");
  });

  it("keeps a slip across scripts a typo", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["Хвала лепо"], answer: "hvala lepa", language: "sr" })
        .kind,
    ).toBe("typo");
  });

  it("keeps different Cyrillic spellings apart even when they read the same in Latin", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["инјекција"], answer: "ињекција", language: "sr" }).kind,
    ).not.toBe("exact");
  });

  it("never crosses scripts for a language written in one", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["Привет"], answer: "privet", language: "ru" }).kind,
    ).toBe("none");
  });
});
