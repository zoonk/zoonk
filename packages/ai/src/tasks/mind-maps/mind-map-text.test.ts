import { describe, expect, it } from "vitest";
import { type MindMapStructure, listMindMapTexts } from "./mind-map-schema";
import { compareMindMapText } from "./mind-map-text";

const structure: MindMapStructure = {
  branches: [
    {
      drawing: "a solar panel",
      explanation: "Recebe luz do sol e fornece eletricidade.",
      points: ["Liga-se à fiação da casa", "Não entrega água quente"],
      title: "Painel fotovoltaico",
    },
    {
      drawing: "an inverter box",
      explanation: "Adapta a corrente contínua para a instalação.",
      points: ["Instalação usa corrente alternada"],
      title: "Inversor",
    },
    {
      drawing: "an electric meter",
      explanation: "Registra a eletricidade que passa.",
      points: ["Fica na ligação com a rede"],
      title: "Medidor",
    },
  ],
  centralIdea: "A luz do sol vira eletricidade usada na edificação.",
  comparison: null,
  summary: "O painel capta a luz e o inversor adapta a corrente.",
  title: "Da luz à eletricidade",
};

const expected = listMindMapTexts({ language: "pt", structure });

const japanese = listMindMapTexts({
  language: "ja",
  structure: {
    branches: [
      {
        drawing: "two stacks of coins",
        explanation: "新しい値から古い値を引く。",
        points: ["40から50なら変化は10。"],
        title: "変化を求める",
      },
      {
        drawing: "a division sign",
        explanation: "変化を古い値と比べる。",
        points: ["10 ÷ 40 = 0.25"],
        title: "もとの値で割る",
      },
      {
        drawing: "an arrow up and an arrow down",
        explanation: "増加はプラス、減少はマイナス。",
        points: ["50から40なら−20%"],
        title: "増えたか減ったか",
      },
    ],
    centralIdea: "変化率は、変化した量をもとの値と比べたもの。",
    comparison: null,
    summary: "変化をもとの値で割って、100をかける。",
    title: "変化率",
  },
});

describe(compareMindMapText, () => {
  it("passes a picture whose words are the map's, whatever the case, lines and bullets", () => {
    const transcript = [
      "DA LUZ À ELETRICIDADE",
      "Ideia central",
      "A luz do sol vira eletricidade",
      "usada na edificação.",
      "1. Painel fotovoltaico",
      "Recebe luz do sol e fornece eletricidade.",
      "• Liga-se à fiação da casa",
      "• Não entrega água quente",
      "2. Inversor",
      "Adapta a corrente contínua para a instalação.",
      "Instalação usa corrente alternada",
      "3. Medidor",
      "Registra a eletricidade que passa.",
      "Fica na ligação com a rede",
      "Resumo: O painel capta a luz e o inversor adapta a corrente.",
    ];

    expect(compareMindMapText({ expected, language: "pt", transcript })).toStrictEqual({
      missing: [],
      passed: true,
      unknown: [],
    });
  });

  it("lets a slip or two through: a swapped letter and a word on a sketch", () => {
    const transcript = [
      ...expected.filter((text) => !text.startsWith("Instalação")),
      "Instalação usa corrente aletrnada",
      "VIP",
    ];

    expect(compareMindMapText({ expected, language: "pt", transcript })).toStrictEqual({
      missing: ["alternada"],
      passed: true,
      unknown: ["aletrnada", "vip"],
    });
  });

  it("keeps the stored picture's brand mark out of the wrong words", () => {
    const transcript = [...expected, "Zoonk"];

    expect(
      compareMindMapText({ allowedWords: ["Zoonk"], expected, language: "pt", transcript }),
    ).toStrictEqual({ missing: [], passed: true, unknown: [] });
  });

  it("fails several wrong words: a misspelling, a missing accent and a sketch's caption", () => {
    const transcript = [
      ...expected.filter((text) => !text.startsWith("Instalação")),
      "Instalação usa corrente altenpada",
      "Recebe luz do sol e fornece eletrica",
      "Subscriber",
    ];

    const result = compareMindMapText({ expected, language: "pt", transcript });

    expect(result.passed).toBe(false);
    expect(result.unknown).toStrictEqual(["altenpada", "eletrica", "subscriber"]);
  });

  it("counts a word broken across two lines and ignores a sketch's dial and stray marks", () => {
    const transcript = [
      ...expected.filter((text) => !text.startsWith("Recebe")),
      "Recebe luz do sol e fornece eletrici",
      "dade.",
      "000123",
      "x",
    ];

    expect(compareMindMapText({ expected, language: "pt", transcript }).passed).toBe(true);
  });

  it("reads a number and its unit the same, spaced or not", () => {
    const result = compareMindMapText({
      expected: ["O ponto tem cerca de 0,2 mm de largura."],
      language: "pt",
      transcript: ["O ponto tem cerca de 0,2mm de largura."],
    });

    expect(result).toStrictEqual({ missing: [], passed: true, unknown: [] });
  });

  it("catches a wrong number inside a formula", () => {
    const result = compareMindMapText({
      expected: ["A planta usa CO2 e libera O2."],
      language: "pt",
      transcript: ["A planta usa CO3 e libera O2."],
    });

    expect(result.unknown).toStrictEqual(["co3"]);
    expect(result.missing).toStrictEqual(["co2"]);
  });

  it("folds capitals the way the map's language does", () => {
    const turkish = compareMindMapText({
      expected: ["Bir atom ne kadar küçük?", "Isı ve ışık"],
      language: "tr",
      transcript: ["BİR ATOM NE KADAR KÜÇÜK?", "ISI VE IŞIK"],
    });

    const german = compareMindMapText({
      expected: ["Die Größe eines Atoms", "Seine Masse und seine Maße"],
      language: "de",
      transcript: ["DIE GRÖSSE EINES ATOMS", "Seine Masse und seine Maße"],
    });

    expect(turkish).toStrictEqual({ missing: [], passed: true, unknown: [] });
    expect(german).toStrictEqual({ missing: [], passed: true, unknown: [] });
  });

  it("still catches a Turkish word lettered with the wrong i and a German one with the wrong s", () => {
    const turkish = compareMindMapText({
      expected: ["Bir atom ne kadar küçük?"],
      language: "tr",
      transcript: ["BIR ATOM NE KADAR KÜÇÜK?"],
    });

    const german = compareMindMapText({
      expected: ["Atome passen auf einen Punkt"],
      language: "de",
      transcript: ["Atome paßen auf einen Punkt"],
    });

    expect(turkish.unknown).toStrictEqual(["bır"]);
    expect(german.unknown).toStrictEqual(["paßen"]);
  });

  it("passes a Japanese picture that wraps its sentences, read in any order", () => {
    const transcript = [
      "中心となる考え",
      "変化率は、変化した量を",
      "1. 変化を求める",
      "新しい値から古い値を引く。",
      "40から50なら変化は10。",
      "もとの値と比べたもの。",
      "変化率",
      "2. もとの値で割る",
      "変化を古い値と比",
      "べる。",
      "10 ÷ 40 = 0.25",
      "3. 増えたか減ったか",
      "増加はプラス、減少はマイナス。",
      "50から40なら-20%",
      "まとめ: 変化をもと",
      "の値で割っ",
      "て、100をかける。",
    ];

    expect(compareMindMapText({ expected: japanese, language: "ja", transcript })).toStrictEqual({
      missing: [],
      passed: true,
      unknown: [],
    });
  });

  it("fails a Japanese picture with several wrong characters", () => {
    const transcript = japanese.map((text) =>
      text
        .replace("変化率は", "変花率は")
        .replace("古い値を引く", "占い値を引く")
        .replace("プラス", "プラヌ"),
    );

    const result = compareMindMapText({ expected: japanese, language: "ja", transcript });

    expect(result.passed).toBe(false);
    expect(result.unknown).toStrictEqual(["変花", "占い", "プラヌ"]);
  });

  it("counts one wrong character in a Japanese word as one wrong word", () => {
    const transcript = japanese.map((text) => text.replace("変化を求める", "変化を求ぬる"));

    expect(compareMindMapText({ expected: japanese, language: "ja", transcript })).toStrictEqual({
      missing: ["求める"],
      passed: true,
      unknown: ["求ぬる"],
    });
  });

  it("fails a picture that leaves out a branch", () => {
    const transcript = expected.filter(
      (text) => !["3. Medidor", "Registra a eletricidade que passa."].includes(text),
    );

    const result = compareMindMapText({ expected, language: "pt", transcript });

    expect(result.passed).toBe(false);
    expect(result.missing).toStrictEqual(["medidor", "registra", "que", "passa"]);
  });
});
