import { describe, expect, it } from "vitest";
import { languageLessonDraft, sameLanguageLessonDraft } from "../_test-utils/language-lesson-draft";
import { cleanWrittenLanguageLesson } from "../write-language-lesson-content";
import { cleanLanguageLesson, cleanLanguageTip } from "./clean-language-lesson";

describe(cleanLanguageLesson, () => {
  it("keeps quoted words in a tip without printing the backticks", () => {
    const draft = languageLessonDraft();

    expect(
      cleanLanguageLesson({
        content: draft,
        knownWords: [],
        sameLanguage: false,
        targetLanguage: "en",
      }),
    ).toMatchObject({
      ...draft,
      tip: {
        ...draft.tip,
        steps: draft.tip.steps.map((step) => ({ ...step, text: step.text.replaceAll("`", "") })),
      },
      words: draft.words.map((word) =>
        word.word === "the rent" ? { ...word, distractors: ["income", "salary"] } : word,
      ),
    });
  });

  it("never leaves two words glued by a dash in one tile, and keeps the dash Russian needs", () => {
    const content = languageLessonDraft();
    const [first, second] = content.sentences;

    const cleaned = cleanLanguageLesson({
      content: {
        ...content,
        sentences: [
          { ...first!, translation: "Hot tea—I'll have it here" },
          { ...second!, sentence: "Это — чай" },
        ],
      },
      knownWords: [],
      sameLanguage: false,
      targetLanguage: "ru",
    });

    expect(cleaned.sentences).toMatchObject([
      { translation: "Hot tea, I'll have it here" },
      { sentence: "Это — чай" },
    ]);
  });

  it("repairs a translation before publication and holds back a word with raw HTML", () => {
    const content = languageLessonDraft();
    const inputs = { learnerLanguage: "pt", targetLanguage: "en", writerInput: { level: "B1" } };
    const [first] = content.words;

    if (!first) {
      throw new Error("Missing word");
    }

    first.translation = "a cau&ccedil;&atilde;o";
    first.note = "Use **a** before `caução`.";

    expect(cleanWrittenLanguageLesson({ content, inputs })?.words[0]).toMatchObject({
      note: first.note,
      translation: "a caução",
    });

    first.word = "<b>deposit</b>";

    expect(cleanWrittenLanguageLesson({ content, inputs })).toBeNull();
  });

  it("drops wrong options that are right: the word itself, another new word, or a word of the sentence", () => {
    const draft = languageLessonDraft();
    const [rent, deposit] = draft.words;
    const [question] = draft.sentences;

    const cleaned = cleanLanguageLesson({
      content: languageLessonDraft({
        sentences: [
          {
            ...question!,
            distractors: ["the", "Rent?", "cost"],
            translationDistractors: ["Quanto", "renda"],
          },
          ...draft.sentences.slice(1),
        ],
        words: [{ ...rent!, distractors: ["The rent", "the deposit", "income"] }, deposit!],
      }),
      knownWords: [],
      sameLanguage: false,
      targetLanguage: "en",
    });

    expect(cleaned.words[0]?.distractors).toStrictEqual(["income"]);
    expect(cleaned.sentences[0]?.distractors).toStrictEqual(["cost"]);
    expect(cleaned.sentences[0]?.translationDistractors).toStrictEqual(["renda"]);
  });

  it("gives a sound tip once, and only beside the respelling it explains", () => {
    const draft = languageLessonDraft();
    const [first, second] = draft.words;
    const tip = "Termine com a boca bem aberta.";

    const clean = (words: typeof draft.words) =>
      cleanLanguageLesson({
        content: { ...draft, words },
        knownWords: [],
        sameLanguage: false,
        targetLanguage: "en",
      }).words.map((word) => word.tip);

    expect(
      clean([
        { ...first!, tip },
        { ...second!, tip },
      ]),
    ).toStrictEqual([tip, null]);

    expect(
      clean([
        { ...first!, pronunciation: null, tip },
        { ...second!, tip },
      ]),
    ).toStrictEqual([null, tip]);
  });

  it("doesn't teach a word the unit already taught, or the same word twice", () => {
    const draft = languageLessonDraft();

    const cleaned = cleanLanguageLesson({
      content: { ...draft, words: [...draft.words, { ...draft.words[1]!, word: "The deposit " }] },
      knownWords: ["the rent"],
      sameLanguage: false,
      targetLanguage: "en",
    });

    expect(cleaned.words.map((word) => word.word)).toStrictEqual(["the deposit", "the utilities"]);
  });

  it("keeps words that differ only by accents or tone marks apart", () => {
    const draft = languageLessonDraft();
    const [word] = draft.words;
    const [sentence] = draft.sentences;
    const [practice] = draft.practice;

    const cleaned = cleanLanguageLesson({
      content: languageLessonDraft({
        practice: [
          {
            ...practice!,
            answer: "mà",
            distractors: ["ma", "má", "để"],
            template: "Tôi mệt [BLANK] vẫn đi",
          },
        ],
        sentences: [
          { ...sentence!, distractors: ["ma", "má", "mạ"], sentence: "Tôi mệt mà vẫn đi" },
        ],
        words: [
          { ...word!, distractors: ["má", "mả", "mã"], translation: "ghost", word: "ma" },
          { ...word!, distractors: ["ma"], translation: "mom", word: "má" },
          { ...word!, distractors: ["ma"], translation: "but", word: "mà" },
          { ...word!, translation: "seedling", word: "mạ" },
          { ...word!, translation: "but", word: "mà" },
        ],
      }),
      knownWords: ["mạ"],
      sameLanguage: false,
      targetLanguage: "en",
    });

    expect(cleaned.words.map((item) => item.word)).toStrictEqual(["ma", "má", "mà"]);
    expect(cleaned.words[0]?.distractors).toStrictEqual(["mả", "mã"]);
    expect(cleaned.sentences[0]?.distractors).toStrictEqual(["ma", "má", "mạ"]);
    expect(cleaned.practice[0]?.distractors).toStrictEqual(["ma", "má", "để"]);
  });

  it("drops practice without exactly one blank or whose wrong options are all the answer", () => {
    const [practice] = languageLessonDraft().practice;

    const cleaned = cleanWrittenLanguageLesson({
      content: languageLessonDraft({
        practice: [
          { ...practice!, template: "How much is the rent?" },
          { ...practice!, template: "[BLANK] much [BLANK] the rent?" },
          { ...practice!, distractors: ["is", "Is"] },
          practice!,
        ],
      }),
      inputs: { learnerLanguage: "pt", targetLanguage: "en", writerInput: { level: "B1" } },
    });

    expect(cleaned?.practice).toMatchObject([practice!]);
    expect(cleaned?.practice).toHaveLength(1);
  });

  it("in the learner's own language, drops a word defined by itself", () => {
    const cleaned = cleanLanguageLesson({
      content: sameLanguageLessonDraft(),
      knownWords: [],
      sameLanguage: true,
      targetLanguage: "en",
    });

    expect(cleaned.words.map((word) => word.word)).toStrictEqual(["water", "grow"]);
  });

  it("keeps a word whose translation looks like it in another language", () => {
    const draft = languageLessonDraft();
    const [rent, ...rest] = draft.words;

    const cleaned = cleanLanguageLesson({
      content: { ...draft, words: [{ ...rent!, translation: "the rent" }, ...rest] },
      knownWords: [],
      sameLanguage: false,
      targetLanguage: "en",
    });

    expect(cleaned.words).toHaveLength(draft.words.length);
  });

  it("writes a Serbian romanization from the text, never the writer's", () => {
    const draft = languageLessonDraft();
    const [word] = draft.words;
    const [sentence, ...sentences] = draft.sentences;

    const cleaned = cleanLanguageLesson({
      content: {
        ...draft,
        sentences: [
          { ...sentence!, romanization: "Koliko je kirija?", sentence: "Колико је кирија?" },
          ...sentences,
        ],
        words: [{ ...word!, romanization: null, word: "кирија" }, ...draft.words.slice(1)],
      },
      knownWords: [],
      sameLanguage: false,
      targetLanguage: "sr",
    });

    expect(cleaned.words[0]?.romanization).toBe("kirija");
    expect(cleaned.sentences[0]?.romanization).toBe("Koliko je kirija?");
  });

  it("keeps a tip's marks as its sentence writes them, one mistake and three steps at most", () => {
    const draft = languageLessonDraft();
    const [first, second] = draft.tip.steps;

    const cleaned = cleanLanguageLesson({
      content: {
        ...draft,
        tip: {
          ...draft.tip,
          steps: [
            {
              ...first!,
              marks: ["how much is", "the rent?", "How much is the rent?", "price"],
              mistake: "How much are the rent?",
            },
            second!,
            { ...second!, mistake: "How much is the utilities?" },
            second!,
          ],
        },
      },
      knownWords: [],
      sameLanguage: false,
      targetLanguage: "en",
    });

    expect(cleaned.tip?.steps).toHaveLength(3);
    expect(cleaned.tip?.steps[0]?.marks).toStrictEqual(["How much is", "the rent?"]);

    expect(cleaned.tip?.steps.map((step) => step.mistake)).toStrictEqual([
      "How much are the rent?",
      null,
      null,
    ]);
  });

  it("places a mark by the sentence's own letters when lowercasing changes their length", () => {
    const draft = languageLessonDraft();
    const [first] = draft.tip.steps;

    const cleaned = cleanLanguageTip({
      sameLanguage: false,
      targetLanguage: "tr",
      tip: {
        ...draft.tip,
        steps: [{ ...first!, marks: ["Misin", "iyi"], mistake: null, sentence: "İyi misin?" }],
      },
    });

    expect(cleaned.steps[0]?.marks).toStrictEqual(["misin", "İyi"]);
  });

  it("keeps a mistake that differs from its sentence only in case or punctuation", () => {
    const draft = languageLessonDraft();
    const [first] = draft.tip.steps;

    const cleaned = cleanLanguageTip({
      sameLanguage: false,
      targetLanguage: "en",
      tip: { ...draft.tip, steps: [{ ...first!, mistake: "i am here.", sentence: "I am here." }] },
    });

    expect(cleaned.steps[0]?.mistake).toBe("i am here.");
  });
});
