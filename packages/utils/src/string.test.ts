import { assert, constantFrom, nat, property, string } from "fast-check";
import { describe, expect, it } from "vitest";
import {
  countWords,
  createEmDashReplacer,
  ensureLocaleSuffix,
  getFirstSentence,
  normalizePunctuation,
  normalizeString,
  removeAccents,
  replaceEmDashes,
  segmentLearnerWords,
  segmentWords,
  splitEdgePunctuation,
  stripPunctuation,
  stripWrappingQuotes,
  toSlug,
  trimPunctuation,
  wordSeparator,
} from "./string";

describe(removeAccents, () => {
  it("removes diacritics from string", () => {
    expect(removeAccents("café")).toBe("cafe");
    expect(removeAccents("naïve")).toBe("naive");
    expect(removeAccents("São Paulo")).toBe("Sao Paulo");
    expect(removeAccents("Zürich")).toBe("Zurich");
    expect(removeAccents("José")).toBe("Jose");
  });

  it("keeps Japanese voiced kana and Korean syllables whole", () => {
    expect(removeAccents("グラフ")).toBe("グラフ");
    expect(removeAccents("그래프")).toBe("그래프");
  });
});

describe(normalizeString, () => {
  it("handles combined transformations", () => {
    expect(normalizeString("  CAFÉ  COM  LEITE  ")).toBe("cafe com leite");
    expect(normalizeString("  São   Paulo   ")).toBe("sao paulo");
  });

  it("removes special characters", () => {
    expect(normalizeString("Café! @Home #1")).toBe("cafe! @home #1");
    expect(normalizeString("  Hello, World!  ")).toBe("hello, world!");
  });
});

describe(ensureLocaleSuffix, () => {
  it("returns slug unchanged for English", () => {
    expect(ensureLocaleSuffix("machine-learning", "en")).toBe("machine-learning");
  });

  it("appends language suffix for non-English", () => {
    expect(ensureLocaleSuffix("machine-learning", "pt")).toBe("machine-learning-pt");
  });

  it("is idempotent when suffix already present", () => {
    expect(ensureLocaleSuffix("machine-learning-pt", "pt")).toBe("machine-learning-pt");
  });
});

describe(toSlug, () => {
  it("basic slug behavior", () => {
    expect(toSlug("Hello World")).toBe("hello-world");
    expect(toSlug("  Hello   World  ")).toBe("hello-world");
    expect(toSlug("hello-world")).toBe("hello-world");
    expect(toSlug("---hello---world---")).toBe("hello-world");
    expect(toSlug("hello\tworld\nfoo")).toBe("hello-world-foo");
    expect(toSlug("UPPERCASE")).toBe("uppercase");
    expect(toSlug("a")).toBe("a");
  });

  it("strips Latin accents", () => {
    expect(toSlug("Café")).toBe("cafe");
    expect(toSlug("São Paulo")).toBe("sao-paulo");
    expect(toSlug("El Niño")).toBe("el-nino");
    expect(toSlug("Über")).toBe("uber");
    expect(toSlug("Façade")).toBe("facade");
    expect(toSlug("Français Español Português")).toBe("francais-espanol-portugues");
  });

  it("preserves CJK characters", () => {
    expect(toSlug("わけはずもの")).toBe("わけはずもの");
    expect(toSlug("日本語が話せます")).toBe("日本語が話せます");
    expect(toSlug("你好世界")).toBe("你好世界");
    expect(toSlug("당근마켓")).toBe("당근마켓");
  });

  it("handles mixed Latin and CJK (the bug fix)", () => {
    expect(toSlug("Estruturas com わけ・はず・もの")).toBe("estruturas-com-わけはずもの");
    expect(toSlug("Estruturas com よう・みたい・らしい")).toBe("estruturas-com-ようみたいらしい");
    expect(toSlug("Condicional com と")).toBe("condicional-com-と");
    expect(toSlug("Condicional com たら")).toBe("condicional-com-たら");

    const slugs = [
      toSlug("Estruturas com わけ・はず・もの"),
      toSlug("Estruturas com よう・みたい・らしい"),
      toSlug("Condicional com と"),
      toSlug("Condicional com たら"),
    ];

    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("removes punctuation and symbols", () => {
    expect(toSlug("dev.ops")).toBe("devops");
    expect(toSlug("john.doe.smith")).toBe("johndoesmith");
    expect(toSlug("Hello (World) [Test]")).toBe("hello-world-test");
    expect(toSlug("Rock & Roll")).toBe("rock-roll");
    expect(toSlug("Hello! @World #1")).toBe("hello-world-1");
    expect(toSlug("5★ stars")).toBe("5-stars");
    expect(toSlug("Hello 😀 World")).toBe("hello-world");
    expect(toSlug("わけ・はず")).toBe("わけはず");
  });

  it("preserves common symbolic course names", () => {
    expect(toSlug("C++")).toBe("c-plus-plus");
    expect(toSlug("C#")).toBe("c-sharp");
    expect(toSlug("F#")).toBe("f-sharp");
    expect(toSlug(".NET")).toBe("dot-net");
    expect(toSlug("Learn .NET")).toBe("learn-dot-net");
  });

  it("truncates to SLUG_MAX_LENGTH", () => {
    const long = "a".repeat(100);

    expect(toSlug(long)).toBe("a".repeat(50));

    expect(
      toSlug("Introduction to Conditional Probability and Bayesian Inference Methods"),
    ).toHaveLength(50);
  });

  it("strips trailing hyphen left by truncation", () => {
    expect(toSlug("Existing Completed Course 7cf0f58c-c844-4e77-b93d-862b088c72e0")).toBe(
      "existing-completed-course-7cf0f58c-c844-4e77-b93d",
    );
  });
});

describe(normalizePunctuation, () => {
  it("removes multiple spaces before punctuation", () => {
    expect(normalizePunctuation("Hello  !")).toBe("Hello!");
  });

  it("handles CJK punctuation", () => {
    expect(normalizePunctuation("これは何 ？")).toBe("これは何？");
  });

  it("handles multiple punctuation in one sentence", () => {
    expect(normalizePunctuation("Bonjour , comment allez-vous ?")).toBe(
      "Bonjour, comment allez-vous?",
    );
  });
});

describe(segmentWords, () => {
  it("splits space-delimited text by spaces", () => {
    expect(segmentWords("Hola mundo")).toStrictEqual(["Hola", "mundo"]);
    expect(segmentWords("Yo veo un gato.")).toStrictEqual(["Yo", "veo", "un", "gato."]);
  });

  it("segments Japanese text into individual words", () => {
    expect(segmentWords("あの山はきれいです")).toStrictEqual([
      "あの",
      "山",
      "は",
      "きれい",
      "です",
    ]);
  });

  it.each([
    ["田中さん、おはようございます", ["田中さん、", "おはようございます"]],
    ["ありがとうございます", ["ありがとうございます"]],
    ["失礼します", ["失礼します"]],
    ["よろしくお願いします", ["よろしく", "お願いします"]],
    ["これ、おねがいします", ["これ、", "おねがいします"]],
    ["すみません、どこですか？", ["すみません、", "どこ", "です", "か？"]],
    ["昨日ご飯を食べました", ["昨日", "ご飯", "を", "食べました"]],
    ["昨日ご飯を食べませんでした", ["昨日", "ご飯", "を", "食べませんでした"]],
    ["昨日スーパーに行きましたか", ["昨日", "スーパー", "に", "行きました", "か"]],
    ["私は学生です。", ["私", "は", "学生", "です。"]],
    ["毎朝コーヒーを飲みます。", ["毎朝", "コーヒー", "を", "飲みます。"]],
    ["部屋はきれいでした", ["部屋", "は", "きれい", "でした"]],
    ["昨日は忙しかったです", ["昨日", "は", "忙しかった", "です"]],
    ["この本は高くないです", ["この", "本", "は", "高くない", "です"]],
    ["何を食べたいですか", ["何", "を", "食べたい", "です", "か"]],
    ["日本語を勉強しています", ["日本語", "を", "勉強しています"]],
    ["駅の前で待っています", ["駅", "の", "前", "で", "待っています"]],
    ["すみません、もう一度言ってください", ["すみません、", "もう一度", "言ってください"]],
    ["お茶をください", ["お茶", "を", "ください"]],
    ["時間がありません", ["時間", "が", "ありません"]],
    ["猫がいます", ["猫", "が", "います"]],
    ["ありますか", ["あります", "か"]],
    ["ありますね", ["あります", "ね"]],
    ["分かりますか", ["分かります", "か"]],
    ["一緒に行きましょう", ["一緒", "に", "行きましょう"]],
    ["静かにしてください", ["静か", "に", "してください"]],
    ["友達と会いました", ["友達", "と", "会いました"]],
    ["行かなければなりません", ["行かなければ", "なりません"]],
    ["窓を開けてもいいですか", ["窓", "を", "開けて", "も", "いい", "です", "か"]],
    ["もういちどおねがいします", ["もう", "いちど", "おねがいします"]],
    ["お元気ですか", ["お元気", "です", "か"]],
    ["美味しかったです", ["美味しかった", "です"]],
    ["本だった", ["本", "だった"]],
    ["いますぐ行きます", ["いま", "すぐ", "行きます"]],
    ["ありますか。", ["あります", "か。"]],
    ["トイレはどこにありますか？", ["トイレ", "は", "どこ", "に", "あります", "か？"]],
    ["行きますよ！", ["行きます", "よ！"]],
    ["日本語ができます", ["日本語", "が", "できます"]],
    ["コーヒーをのみます", ["コーヒー", "を", "のみます"]],
    ["町でてんぷらを食べます", ["町", "で", "てんぷら", "を", "食べます"]],
    ["本をもらいました", ["本", "を", "もらいました"]],
    ["彼にもらいました", ["彼", "に", "もらいました"]],
    ["ここにいました", ["ここ", "に", "いました"]],
  ])("keeps the endings of Japanese %j on their word", (text, words) => {
    expect(segmentWords(text)).toStrictEqual(words);
  });

  it("filters empty tokens from consecutive spaces", () => {
    expect(segmentWords("hello  world")).toStrictEqual(["hello", "world"]);
    expect(segmentWords("a  b  c")).toStrictEqual(["a", "b", "c"]);
  });

  it("attaches French-style punctuation to preceding word", () => {
    expect(segmentWords("Comment allez-vous ?")).toStrictEqual(["Comment", "allez-vous?"]);
    expect(segmentWords("Bonjour !")).toStrictEqual(["Bonjour!"]);
  });

  it("keeps connector-linked tokens intact without spaces", () => {
    expect(segmentWords("gato-prueba")).toStrictEqual(["gato-prueba"]);
    expect(segmentWords("l'heure")).toStrictEqual(["l'heure"]);
    expect(segmentWords("allez-vous?")).toStrictEqual(["allez-vous?"]);
  });

  it("keeps surrounding punctuation on non-space tokens", () => {
    expect(segmentWords("¿Hola?")).toStrictEqual(["¿Hola?"]);
  });
});

describe(wordSeparator, () => {
  it("is a space where segmentWords splits at spaces and nothing where it finds words", () => {
    expect(wordSeparator("o portão")).toBe(" ");
    expect(wordSeparator("新幹線に乗ります。")).toBe("");
    expect(wordSeparator("Bonjour !")).toBe("");
  });
});

describe(segmentLearnerWords, () => {
  it.each([
    ["私は学生です。", ["私は", "学生です。"]],
    ["彼は「はい」と言った。", ["彼は", "「はい」と", "言った。"]],
    ["私はiPhone 15を使います", ["私は", "iPhone", "15を", "使います"]],
    ["コーヒー・ケーキ3個", ["コーヒー・ケーキ", "3個"]],
    ["東京ﾊﾞｽに乗る", ["東京", "ﾊﾞｽに", "乗る"]],
    ["東京大学", ["東京大学"]],
    ["毎日勉強します。", ["毎日", "勉強します。"]],
    ["今日中に来週末の予定を決めます。", ["今日中に", "来週末の", "予定を", "決めます。"]],
    ["毎日新聞を読みます。", ["毎日新聞を", "読みます。"]],
    ["明日香村に行きます。", ["明日香村に", "行きます。"]],
    ["毎日曜日に泳ぎます。", ["毎日曜日に", "泳ぎます。"]],
    ["今日子さんに会います。", ["今日子さんに", "会います。"]],
    ["今日子供と出かけます。", ["今日", "子供と", "出かけます。"]],
    ["毎日、写真を撮ります。", ["毎日、", "写真を", "撮ります。"]],
    ["今日2時に会います。", ["今日", "2時に", "会います。"]],
  ])("splits Japanese %j into phrases", (text, phrases) => {
    expect(segmentLearnerWords(text)).toStrictEqual(phrases);
  });

  it("splits other languages as segmentWords does", () => {
    expect(segmentLearnerWords("Oui , je suis là !")).toStrictEqual(["Oui,", "je", "suis", "là!"]);
    expect(segmentLearnerWords("저는 학생이에요.")).toStrictEqual(["저는", "학생이에요."]);
  });
});

describe(countWords, () => {
  it("counts words between spaces", () => {
    expect(countWords("Yo veo un gato - ¿y tú?")).toBe(6);
  });

  it("counts the words of text written without spaces", () => {
    expect(countWords("私は学生です。毎朝コーヒーを飲みます。")).toBeGreaterThanOrEqual(8);
    expect(countWords("私はiPhone 15を使います")).toBeGreaterThanOrEqual(5);
  });
});

describe(replaceEmDashes, () => {
  it.each([
    [
      "Na contestação — a defesa escrita de quem responde — o advogado assina.",
      "Na contestação, a defesa escrita de quem responde, o advogado assina.",
    ],
    [
      "Cabem perdas e danos — reparação do prejuízo —, não anulação.",
      "Cabem perdas e danos, reparação do prejuízo, não anulação.",
    ],
    ["Clarify—don't guess.", "Clarify, don't guess."],
    ["— Could you repeat that?\n— Sure.", "Could you repeat that?\nSure."],
  ])("turns %j into %j", (text, expected) => {
    expect(replaceEmDashes(text)).toBe(expected);
  });

  it.each([
    ["| Delivery | — | $14 |", "| Delivery | – | $14 |"],
    ["| Item | Cost |\n|---|---|\n| Tax | — |", "| Item | Cost |\n|---|---|\n| Tax | – |"],
  ])(
    "keeps a table cell that holds only a dash as a mark for none, as an en dash: %j",
    (text, expected) => {
      expect(replaceEmDashes(text)).toBe(expected);
    },
  );

  it.each([
    ["| Fee | 12 — 14 |", "| Fee | 12, 14 |"],
    ["— |x| is the distance from zero.", "|x| is the distance from zero."],
  ])("reads any other dash beside a pipe as prose: %j", (text, expected) => {
    expect(replaceEmDashes(text)).toBe(expected);
  });

  it("keeps en dashes, which join ranges", () => {
    expect(replaceEmDashes("Nível B1–B2, artigos 1º–5º")).toBe("Nível B1–B2, artigos 1º–5º");
  });

  it.each([
    [
      "Rode `print('a — b')` — e veja:\n```python\nprint('a — b')\n```\nPronto — fim.",
      "Rode `print('a — b')`, e veja:\n```python\nprint('a — b')\n```\nPronto, fim.",
    ],
    ["Rode —\n```\n— x\n```\n— Sim.", "Rode\n```\n— x\n```\nSim."],
  ])("keeps code as written in %j", (text, expected) => {
    expect(replaceEmDashes(text)).toBe(expected);
  });
});

function stream(pieces: string[]): string {
  const replacer = createEmDashReplacer();
  return pieces.map((piece) => replacer.push(piece)).join("") + replacer.end();
}

describe(createEmDashReplacer, () => {
  const TEXTS = [
    "Na contestação — a defesa escrita de quem responde — o advogado assina.",
    "— Could you repeat that?\n— Sure.",
    "Rode `a — b` — e veja:\n```js\nf('a — b');\n```\n— Sim — `x`.",
    "| A | B |\n|---|---|\n| x | — |\n—| — y | z — |\nTax \\| — fim",
  ];

  it.each(TEXTS)("reads %j as the whole text would, wherever the stream cuts it", (text) => {
    const expected = replaceEmDashes(text);
    const characters = text.split("");

    expect(stream(characters)).toBe(expected);

    characters.forEach((_, index) => {
      expect(stream([text.slice(0, index), text.slice(index)])).toBe(expected);
    });
  });

  it("sends a piece's words right away, holding back only what a dash could still change", () => {
    const replacer = createEmDashReplacer();

    expect(replacer.push("Sim, dá ")).toBe("Sim, dá");
    expect(replacer.push("— e")).toBe(", e");
    expect(replacer.end()).toBe("");
  });

  it("reads any text as the whole text would, wherever the stream cuts it", async () => {
    const pieces = constantFrom(
      "a",
      " ",
      "—",
      "`",
      "```",
      "~",
      "~~~",
      "\n",
      ".",
      "x — y",
      "|",
      "\\",
    );

    await assert(
      property(
        string({ maxLength: 16, unit: pieces }),
        nat({ max: 64 }),
        nat({ max: 64 }),
        (text, first, second) => {
          const [from, to] = [first, second].toSorted((left, right) => left - right);
          const cuts = [text.slice(0, from), text.slice(from, to), text.slice(to)];

          expect(stream(cuts)).toBe(replaceEmDashes(text));
        },
      ),
    );
  });
});

describe(trimPunctuation, () => {
  it("drops the punctuation around a word and keeps what's inside it", () => {
    expect(trimPunctuation("rent?")).toBe("rent");
    expect(trimPunctuation("¿Cuánto")).toBe("Cuánto");
    expect(trimPunctuation("don't,")).toBe("don't");
    expect(trimPunctuation(" «l'eau» ")).toBe("l'eau");
    expect(trimPunctuation("「駅」")).toBe("駅");
    expect(trimPunctuation("नमस्ते।")).toBe("नमस्ते");
  });
});

describe(splitEdgePunctuation, () => {
  it.each([
    ["¿Hola?", { after: "?", before: "¿", word: "Hola" }],
    ["乗ります。", { after: "。", before: "", word: "乗ります" }],
    ["काम", { after: "", before: "", word: "काम" }],
  ])("sets the punctuation around %s apart and keeps what's inside", (text, expected) => {
    expect(splitEdgePunctuation(text)).toStrictEqual(expected);
  });
});

describe(stripPunctuation, () => {
  it("removes punctuation from text", () => {
    expect(stripPunctuation("hello!")).toBe("hello");
    expect(stripPunctuation("world?")).toBe("world");
    expect(stripPunctuation("a,b.c")).toBe("abc");
  });

  it("keeps the vowel signs that tell words apart", () => {
    expect(stripPunctuation("काम।")).toBe("काम");
    expect(stripPunctuation("สวัสดี!")).toBe("สวัสดี");
  });
});

describe(stripWrappingQuotes, () => {
  it("removes one outer pair of matching quotes", () => {
    expect(stripWrappingQuotes('  "hello there"  ')).toBe("hello there");
    expect(stripWrappingQuotes("“hello there”")).toBe("hello there");
    expect(stripWrappingQuotes("‘hello there’")).toBe("hello there");
  });

  it("leaves unmatched or inner quotes alone", () => {
    expect(stripWrappingQuotes('"hello there')).toBe('"hello there');
    expect(stripWrappingQuotes('He said "wait" and left.')).toBe('He said "wait" and left.');
  });

  it("strips outer single quotes when the inner text only has apostrophes", () => {
    expect(stripWrappingQuotes("'It's ready'")).toBe("It's ready");
    expect(stripWrappingQuotes("‘It’s ready’")).toBe("It’s ready");
  });

  it("preserves quotes around the first and last words", () => {
    expect(stripWrappingQuotes('"this" should preserve quotes in the first and last "words"')).toBe(
      '"this" should preserve quotes in the first and last "words"',
    );

    expect(stripWrappingQuotes("“this” should preserve quotes in the first and last “words”")).toBe(
      "“this” should preserve quotes in the first and last “words”",
    );

    expect(stripWrappingQuotes("'this' should preserve quotes in the first and last 'words'")).toBe(
      "'this' should preserve quotes in the first and last 'words'",
    );

    expect(stripWrappingQuotes("‘this’ should preserve quotes in the first and last ‘words’")).toBe(
      "‘this’ should preserve quotes in the first and last ‘words’",
    );
  });
});

describe(getFirstSentence, () => {
  it("keeps only the first sentence, trimmed", () => {
    expect(
      getFirstSentence(
        "A matemática estuda números e formas. O curso desenvolve raciocínio lógico.",
        "pt",
      ),
    ).toBe("A matemática estuda números e formas.");
  });

  it("splits sentences in languages without spaces", () => {
    expect(getFirstSentence("日本語は日本の言語です。会話を学びます。", "ja")).toBe(
      "日本語は日本の言語です。",
    );
  });
});
