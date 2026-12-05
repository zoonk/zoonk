import { describe, expect, it } from "vitest";
import {
  hasMissedStart,
  isSentenceToSay,
  matchSpokenAnswer,
  pickWordsToExplain,
} from "./spoken-answer-match";

describe(hasMissedStart, () => {
  const RENT = "How much is the rent?";
  const MADRID = "Lucía vive en Madrid";

  it.each<{
    expected: boolean;
    heard: string;
    language?: string;
    name: string;
    sentence?: string;
    startup?: number;
  }>([
    { expected: true, heard: "much is the rent", name: "a missed opening word", startup: 400 },
    {
      expected: true,
      heard: "Who much is the rent",
      name: "a different opening word",
      startup: 700,
    },
    { expected: true, heard: "is the rent", name: "several opening words", startup: 700 },
    {
      expected: false,
      heard: "How much was the rent",
      name: "a wrong word in the middle",
      startup: 700,
    },
    { expected: false, heard: "much is the bed", name: "errors after the opening", startup: 700 },
    {
      expected: true,
      heard: "rent",
      name: "as many opening words as a slow start can hide",
      startup: 1450,
    },
    {
      expected: false,
      heard: "rent",
      name: "more opening words than the start can hide",
      startup: 450,
    },
    {
      expected: true,
      heard: "Turín",
      language: "es",
      name: "a short sentence said before the start",
      sentence: MADRID,
      startup: 1000,
    },
    {
      expected: true,
      heard: "",
      language: "es",
      name: "a silent take after a slow start",
      sentence: MADRID,
      startup: 1000,
    },
    {
      expected: false,
      heard: "",
      language: "es",
      name: "a sentence longer than the start can hide",
      sentence: MADRID,
      startup: 450,
    },
    {
      expected: false,
      heard: "请问，最近的图书馆在哪里？",
      language: "zh",
      name: "a wrong word in the middle of an unspaced sentence",
      sentence: "请问，最近的地铁站在哪里？",
      startup: 700,
    },
    {
      expected: true,
      heard: "最近的地铁站在哪里？",
      language: "zh",
      name: "a lost opening of an unspaced sentence",
      sentence: "请问，最近的地铁站在哪里？",
      startup: 700,
    },
    { expected: false, heard: RENT, name: "a correct take", startup: 700 },
    { expected: false, heard: "much is the rent", name: "no mic timing" },
    { expected: false, heard: "much is the rent", name: "a faster mic start", startup: 399 },
  ])(
    "returns $expected for $name",
    ({ expected, heard, language = "en", sentence = RENT, startup }) => {
      expect(hasMissedStart({ expected: sentence, heard, language, micStartupMs: startup })).toBe(
        expected,
      );
    },
  );
});

describe(matchSpokenAnswer, () => {
  it.each([
    {
      correct: true,
      expected: "My email address is alex@example.com",
      heard: "My email address is alex at example dot com",
    },
    { correct: true, expected: "Is it alex at example dot com?", heard: "Is it alex@example.com?" },
    { correct: true, expected: "Email alex@example.com", heard: "Email alex @example.com" },
    { correct: true, expected: "Email alex@example.com", heard: "Email alex@ example.com" },
    { correct: true, expected: "Email alex@example.com", heard: "Email alex @ example.com" },
    { correct: true, expected: "Email alex @ example.com", heard: "Email alex@example.com" },
    { correct: false, expected: "Email alex@example.com", heard: "Email alex @ example.org" },
    {
      correct: true,
      expected: "My email is alex@example.com",
      heard: "My email is alex at example.com",
    },
    {
      correct: true,
      expected: "My email is alex@example.com",
      heard: "My email is alex at example. com",
    },
    {
      correct: true,
      expected: "My email is alex@example.co.uk",
      heard: "My email is alex@example.co. uk",
    },
    {
      correct: true,
      expected: "My email is alex@example.co.uk. Please reply.",
      heard: "My email is alex@example.co. uk please reply",
    },
    {
      correct: true,
      expected: "My email is alex@example.com. Can you reply?",
      heard: "my email is alex@example.com. can you reply",
    },
    {
      correct: true,
      expected: "Email alex@example.com. Don't forget.",
      heard: "Email alex@example.com. Don't forget.",
    },
    {
      correct: true,
      expected: "Email alex@example.com. Can not reply today.",
      heard: "email alex@example.com. can’t reply today",
    },
    {
      correct: true,
      expected: "Email alex@example.com. Won’t reply today.",
      heard: "email alex@example.com. will not reply today",
    },
    {
      correct: true,
      expected: "Email alex@example.com. Don't use sam@example.org.",
      heard: "email alex at example dot com. do not use sam at example dot org",
    },
    {
      correct: true,
      expected: "My email is alex@example.co.uk. Please reply.",
      heard: "my email is alex@example.co. UK. please reply",
    },
    {
      correct: false,
      expected: "My email is alex@example.co.uk",
      heard: "my email is alex@example.co. us",
    },
    {
      correct: false,
      expected: "My email is alex@example.co",
      heard: "my email is alex@example.co. uk",
    },
    {
      correct: false,
      expected: "My email is alex@example.com. Can you reply?",
      heard: "my email is alex@example.com.can you reply",
    },
    {
      correct: true,
      expected: "Email alex.smith@example.com.",
      heard: "Email alex period smith at example dot com.",
    },
    {
      correct: true,
      expected: "Send it to alex.smith+work@example.co.uk",
      heard: "Send it to Alex dot Smith plus work at example dot co dot uk",
    },
    {
      correct: false,
      expected: "My email address is alex@example.com",
      heard: "My email address is alex at example dot org",
    },
    {
      correct: false,
      expected: "Is it alex at example dot com?",
      heard: "Is it alex@mail.example.com?",
    },
    {
      correct: false,
      expected: "My email address is alex@example.com",
      heard: "My email address is alex example com",
    },
  ])("grades $heard against $expected as $correct", ({ correct, expected, heard }) => {
    expect(matchSpokenAnswer({ expected, heard, language: "en" }).isCorrect).toBe(correct);
  });

  it("keeps ordinary words separate when comparing a sentence about a dot", () => {
    const result = matchSpokenAnswer({
      expected: "Look at the dot on the map",
      heard: "Look at a dot on the map",
      language: "en",
    });

    expect(result.normalizedHeard).toBe("look at a dot on the map");

    expect(result.words.filter((word) => word.status !== "correct")).toStrictEqual([
      { heard: "a", status: "different", text: "the" },
    ]);
  });

  it("accepts the sentence regardless of case and punctuation", () => {
    const match = matchSpokenAnswer({
      expected: "Is the apartment still available?",
      heard: "is the apartment still available",
      language: "en",
    });

    expect(match.isCorrect).toBe(true);
    expect(match.score).toBe(1);

    expect(match.words.map((word) => word.status)).toStrictEqual(
      Array.from({ length: 5 }, () => "correct"),
    );
  });

  it("lines a mispronounced word up with the word it replaced", () => {
    const match = matchSpokenAnswer({
      expected: "How much is the rent?",
      heard: "How much is the hent?",
      language: "en",
    });

    expect(match.isCorrect).toBe(false);
    expect(match.score).toBe(0.8);
    expect(match.words.at(-1)).toStrictEqual({ heard: "hent", status: "different", text: "rent?" });
  });

  it("marks words that weren't heard as missed", () => {
    const match = matchSpokenAnswer({
      expected: "Is the apartment still available?",
      heard: "Is the apartment available?",
      language: "en",
    });

    expect(match.words.find((word) => word.status !== "correct")).toStrictEqual({
      heard: null,
      status: "missed",
      text: "still",
    });
  });

  it("treats English contractions and their long forms as the same words", () => {
    const match = matchSpokenAnswer({
      expected: "I've lived here since 2020.",
      heard: "I have lived here since 2020",
      language: "en",
    });

    expect(match.isCorrect).toBe(true);
  });

  it("accepts an 's or 'd contraction said in full, in either of its long forms", () => {
    const pairs = [
      ["What's your phone number?", "What is your phone number?"],
      ["She's been here before.", "She has been here before."],
      ["I'd like a coffee.", "I would like a coffee."],
      ["We'd already left.", "We had already left."],
      ["What is your name?", "What's your name?"],
      ["She's here and she is happy.", "She is here and she is happy."],
      ["She is here and she's happy.", "She's here and she's happy."],
      ["She's happy because she's won.", "She is happy because she has won."],
      ["I'd go if I'd finished.", "I would go if I had finished."],
    ];

    for (const [expected = "", heard = ""] of pairs) {
      expect(matchSpokenAnswer({ expected, heard, language: "en" }).isCorrect).toBe(true);
    }
  });

  it("compares words that are also names of built-in object properties", () => {
    const match = matchSpokenAnswer({
      expected: "The constructor works.",
      heard: "The constructor works.",
      language: "en",
    });

    expect(match.isCorrect).toBe(true);
  });

  it("still flags another word in place of an 's contraction", () => {
    const match = matchSpokenAnswer({
      expected: "What's your name?",
      heard: "What was your name?",
      language: "en",
    });

    expect(match.words[0]).toStrictEqual({
      heard: "what was",
      status: "different",
      text: "What's",
    });
  });

  it("shows what was heard of a word that was only partly said", () => {
    const match = matchSpokenAnswer({
      expected: "I've lived here since 2020.",
      heard: "I live here since 2020",
      language: "en",
    });

    expect(match.words.slice(0, 2)).toStrictEqual([
      { heard: "i", status: "different", text: "I've" },
      { heard: "live", status: "different", text: "lived" },
    ]);
  });

  it("keeps accents, because they change words", () => {
    const match = matchSpokenAnswer({
      expected: "O apartamento ainda está disponível?",
      heard: "O apartamento ainda esta disponível",
      language: "pt",
    });

    expect(match.words[3]).toStrictEqual({ heard: "esta", status: "different", text: "está" });
  });

  it("doesn't fail an answer for extra filler words", () => {
    const match = matchSpokenAnswer({
      expected: "¿Cuánto cuesta el alquiler?",
      heard: "Eh, ¿cuánto cuesta el alquiler?",
      language: "es",
    });

    expect(match.isCorrect).toBe(true);
    expect(match.normalizedHeard).toBe("eh cuánto cuesta el alquiler");
  });

  it("gives no credit when nothing was heard", () => {
    const match = matchSpokenAnswer({ expected: "Good morning", heard: "", language: "en" });

    expect(match.isCorrect).toBe(false);
    expect(match.score).toBe(0);
    expect(match.words.every((word) => word.status === "missed")).toBe(true);
  });

  it("accepts Chinese heard in traditional characters for a sentence written in simplified ones", () => {
    const match = matchSpokenAnswer({
      expected: "请问，最近的地铁站在哪里？",
      heard: "請問最近的地鐵站在哪裡？",
      language: "zh",
    });

    expect(match.isCorrect).toBe(true);
  });

  it("still flags a different Chinese word, showing what was heard without spaces", () => {
    const match = matchSpokenAnswer({
      expected: "请问，最近的地铁站在哪里？",
      heard: "请问，最近的图书馆在哪里？",
      language: "zh",
    });

    expect(match.isCorrect).toBe(false);
    expect(match.words[0]?.heard).toBe("请问最近的图书馆在哪里");
  });

  it("accepts Cantonese heard in simplified characters for a sentence written in traditional ones", () => {
    const match = matchSpokenAnswer({
      expected: "唔該，請問地鐵站喺邊度？",
      heard: "唔该请问地铁站喺边度",
      language: "yue",
    });

    expect(match.isCorrect).toBe(true);
  });

  it("doesn't fail Japanese for a comma the transcript left out", () => {
    const match = matchSpokenAnswer({
      expected: "先週、友達と京都に行きました。",
      heard: "先週友達と京都に行きました",
      language: "ja",
    });

    expect(match.isCorrect).toBe(true);
  });

  it("compares Turkish in Turkish casing", () => {
    const match = matchSpokenAnswer({
      expected: "Işıklar İzmir'de yanıyor.",
      heard: "ışıklar izmir'de yanıyor",
      language: "tr",
    });

    expect(match.isCorrect).toBe(true);
  });

  it("reads letters joined by hyphens as the letters spelled out", () => {
    const match = matchSpokenAnswer({
      expected: "My name is Emma, E-M-M-A.",
      heard: "My name is Emma. E, M, M, A.",
      language: "en",
    });

    expect(match.isCorrect).toBe(true);
  });

  it("reads digit groups joined by hyphens as the same digits written apart", () => {
    const match = matchSpokenAnswer({
      expected: "My phone number is 234-555-0123",
      heard: "My phone number is 234 555 0123.",
      language: "en",
    });

    expect(match.isCorrect).toBe(true);
  });
});

describe(isSentenceToSay, () => {
  it("counts the words a learner reads, in scripts with and without spaces", () => {
    expect(
      ["Rent!", "Can't.", "你好", "Is the rent due?", "我喜欢喝茶。", "ฉันชอบกินข้าว", "ខ្ញុំស្រលាញ់អ្នក"].map(
        (text) => isSentenceToSay(text),
      ),
    ).toStrictEqual([false, false, false, true, true, true, true]);
  });
});

describe(pickWordsToExplain, () => {
  it("explains at most two words, words heard differently first", () => {
    const words = matchSpokenAnswer({
      expected: "The apartment has two big bedrooms",
      heard: "The apartament has tree bedrooms",
      language: "en",
    }).words;

    expect(pickWordsToExplain(words).map((word) => word.text)).toStrictEqual(["apartment", "two"]);
  });
});
