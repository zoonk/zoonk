import { describe, expect, it } from "vitest";
import { matchTypedAnswer, normalizeTypedAnswer, toTypedAnswerKey } from "./typed-answer-match";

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

function match(answer: string, accepted = "11,88%", language = "en") {
  return matchTypedAnswer({ acceptedAnswers: [accepted], answer, language });
}

describe(toTypedAnswerKey, () => {
  it("gives a saved key the same key again", () => {
    const keys = [
      "n!",
      "C#",
      "!done",
      "(n + 1)!",
      "n % 2",
      "− 3",
      "5 - 3",
      "(1,200)",
      "x >= 3",
      "a -> b",
      "1,5",
      "(Paris)",
      "(+5)",
      "!(a && b)",
    ].map((answer) => toTypedAnswerKey(answer));

    expect(keys.map((key) => toTypedAnswerKey(key))).toStrictEqual(keys);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe(matchTypedAnswer, () => {
  it("matches the same answer written differently without a model", () => {
    expect(
      matchTypedAnswer({
        acceptedAnswers: ["Photosynthesis"],
        answer: "photosynthesis.",
        language: "en",
      }),
    ).toStrictEqual({ acceptedAnswer: "Photosynthesis", kind: "exact" });
  });

  it("compares numbers by value", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["0.5"], answer: "0,50", language: "en" }).kind,
    ).toBe("exact");

    expect(matchTypedAnswer({ acceptedAnswers: ["0.5"], answer: ".5", language: "en" }).kind).toBe(
      "exact",
    );

    expect(matchTypedAnswer({ acceptedAnswers: ["12"], answer: "13", language: "en" }).kind).toBe(
      "none",
    );
  });

  it("keeps a number's sign, written with a minus sign or a hyphen", () => {
    expect(matchTypedAnswer({ acceptedAnswers: ["−3"], answer: "-3", language: "en" }).kind).toBe(
      "exact",
    );

    expect(matchTypedAnswer({ acceptedAnswers: ["-3"], answer: "−3", language: "en" }).kind).toBe(
      "exact",
    );

    expect(matchTypedAnswer({ acceptedAnswers: ["−3"], answer: "3", language: "en" }).kind).toBe(
      "none",
    );

    expect(matchTypedAnswer({ acceptedAnswers: ["3"], answer: "−3", language: "en" }).kind).toBe(
      "none",
    );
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
    expect(
      matchTypedAnswer({ acceptedAnswers: ["1985"], answer: "1986", language: "en" }).kind,
    ).toBe("none");

    expect(
      matchTypedAnswer({ acceptedAnswers: ["year 1985"], answer: "year 1986", language: "en" })
        .kind,
    ).toBe("none");
  });

  it("reads a thousands separator the way the answer's language writes it", () => {
    expect(
      [
        match("1000", "1,000"),
        match("12500", "12,500"),
        match("12500 km", "12,500 km"),
        match("1000", "1.000", "pt"),
        match("1000", "1,000", "es"),
        match("12 500", "12500", "fr"),
        match("1.234,5", "1,234.5"),
        match("10", "10.000"),
        match("1,5", "1,500", "pt"),
      ].map(({ kind }) => kind),
    ).toStrictEqual(Array.from({ length: 9 }, () => "exact"));

    expect(
      [
        match("1", "1,000"),
        match("12.5", "12,500"),
        match("13", "12,500"),
        match("1", "1.000", "pt"),
        match("12.500", "12,500"),
        match("1,500", "1.500", "pt"),
        match("125", "0.125"),
        match("1200", "(1,200)"),
        match("[1200]", "[1,200]"),
      ].map(({ kind }) => kind),
    ).toStrictEqual(Array.from({ length: 9 }, () => "none"));
  });

  it.each([
    ["x < 3", "x > 3"],
    ["≤ 5", "≥ 5"],
    ["2*3", "2+3"],
    ["C", "C++"],
    ["C", "C#"],
    ["n", "n!"],
    ["done", "!done"],
    ["[2, 5]", "(2, 5]"],
    ["2 + 3 * 4", "(2 + 3) * 4"],
    ["a < b", "a > b"],
    ["3", "− 3"],
    ["n - 2", "n % 2"],
    ["5 3", "5 - 3"],
  ])("never matches %j to %j, which says something else", (answer, accepted) => {
    expect(match(answer, accepted).kind).toBe("none");
  });

  it.each([
    ["x>3", "x > 3"],
    ["x >= 3", "x ≥ 3"],
    ["2 × 3", "2*3"],
    ["50", "50%"],
    ["$20", "20"],
    ["+5", "5"],
    ["2, 3", "(2, 3)"],
    ["3.14", "≈ 3.14"],
    ["Paris!", "Paris"],
    ["-3", "− 3"],
    ["n-2", "n − 2"],
    ["(1, 200)", "(1,200)"],
    ["a dog a cat", "a dog - a cat"],
  ])("matches %j to %j, which only look different", (answer, accepted) => {
    expect(match(answer, accepted).kind).toBe("exact");
  });

  it("matches an answer that is only a symbol", () => {
    expect(match(">", ">").kind).toBe("exact");
    expect(match("<", ">").kind).toBe("none");
  });

  it.each([
    ["hypotension", "hypertension"],
    ["decrease", "increase"],
    ["endothermic", "exothermic"],
    ["deductive", "inductive"],
    ["exportação", "importação"],
    ["morality", "mortality"],
    ["alkane", "alkene"],
    ["asymmetrical", "symmetrical"],
    ["avô", "avó"],
    ["recieve", "receive"],
  ])("leaves %j for %j to a model, since it can be another word", (answer, accepted) => {
    expect(match(answer, accepted)).toStrictEqual({ acceptedAnswer: accepted, kind: "close" });
  });

  it("tells a missing accent from a slip in a long word", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["São Paulo"], answer: "Sao Paulo", language: "en" })
        .kind,
    ).toBe("typo");

    expect(
      matchTypedAnswer({
        acceptedAnswers: ["photosynthesis"],
        answer: "photosyntesis",
        language: "en",
      }),
    ).toStrictEqual({ acceptedAnswer: "photosynthesis", kind: "slip" });

    expect(match("the mitochondira", "The mitochondria").kind).toBe("slip");
  });

  it("allows no slip in short words, where one letter makes another word", () => {
    expect(matchTypedAnswer({ acceptedAnswers: ["cat"], answer: "car", language: "en" }).kind).toBe(
      "none",
    );
  });

  it("does not stretch the typo allowance to different words", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["mitochondria"], answer: "chloroplast", language: "en" })
        .kind,
    ).toBe("none");

    expect(
      matchTypedAnswer({ acceptedAnswers: ["automobile"], answer: "car", language: "en" }).kind,
    ).toBe("none");
  });

  it.each([
    ["ışık", "Işık"],
    ["izmir", "İzmir"],
  ])("matches Turkish %j to %j in Turkish casing", (answer, accepted) => {
    expect(matchTypedAnswer({ acceptedAnswers: [accepted], answer, language: "tr" })).toStrictEqual(
      { acceptedAnswer: accepted, kind: "exact" },
    );
  });

  it("keeps the Turkish dotless and dotted i apart", () => {
    expect(matchTypedAnswer({ acceptedAnswers: ["kır"], answer: "kir", language: "en" }).kind).toBe(
      "none",
    );
  });

  it("prefers an exact match over a typo match", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["colour", "color"], answer: "color", language: "en" }),
    ).toStrictEqual({ acceptedAnswer: "color", kind: "exact" });
  });

  it("returns no match for blank answers or when nothing is accepted", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["yes"], answer: " ?! ", language: "en" }).kind,
    ).toBe("none");

    expect(matchTypedAnswer({ acceptedAnswers: [], answer: "anything", language: "en" }).kind).toBe(
      "none",
    );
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

  it("keeps a slip across scripts close", () => {
    expect(
      matchTypedAnswer({ acceptedAnswers: ["Хвала лепо"], answer: "hvala lepa", language: "sr" })
        .kind,
    ).toBe("close");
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
