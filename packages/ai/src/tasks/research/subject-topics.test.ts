import { describe, expect, it } from "vitest";
import { toReadableTopics } from "./subject-topics";

describe(toReadableTopics, () => {
  it("ends a topic where a scattered formula starts and drops a symbol font's glyphs", () => {
    const read = toReadableTopics({
      matrix: [],
      topicHeadings: [
        {
          firstTopic: "1.4.8 Закон сохранения энергии: E \uF03D E кин + E потенц",
          name: "Механика",
        },
      ],
      topics: [
        "1.4.8 Закон сохранения энергии: E \uF03D E кин + E потенц",
        "3.4.4 ЭДС индукции в проводнике длиной l , движущемся со скоростью \uF075 в поле B : sin \uF03D i Bl",
        "4. Leis de Newton = dinâmica",
        "2.1.9 Уравнение p nkT =",
        "3.2.3 Закон Ома для участка цепи",
        "3.1.6 Принцип суперпозиции электрических полей: 1 2 1 2 ... , ..",
        "3.6.4 Laws 1, 2 and 3 of refraction",
        "3.1.7 Проводники в электростатическом поле. Условие равновесия зарядов: 0 E = , вн",
        "Composizione di funzioni. Esistenza e unicità delle soluzioni di equazioni del tipo f(x) = a, funzioni invertibili",
      ],
    });

    expect(read.topics).toStrictEqual([
      "1.4.8 Закон сохранения энергии",
      "3.4.4 ЭДС индукции в проводнике длиной l , движущемся со скоростью в поле B",
      "4. Leis de Newton = dinâmica",
      "2.1.9 Уравнение p nkT =",
      "3.2.3 Закон Ома для участка цепи",
      "3.1.6 Принцип суперпозиции электрических полей",
      "3.6.4 Laws 1, 2 and 3 of refraction",
      "3.1.7 Проводники в электростатическом поле. Условие равновесия зарядов",
      "Composizione di funzioni. Esistenza e unicità delle soluzioni di equazioni del tipo f(x) = a, funzioni invertibili",
    ]);

    expect(read.topicHeadings[0]?.firstTopic).toBe(read.topics[0]);
  });

  it("drops a control character written inside a copied word, so the topic is still the notice's", () => {
    const read = toReadableTopics({
      matrix: [],
      topicHeadings: [],
      topics: [
        "Formulaç\u0000ão e monitoramento de políticas públicas",
        "Formulaç\u0003ão e verificação de hipóteses analíticas",
      ],
    });

    expect(read.topics).toStrictEqual([
      "Formulação e monitoramento de políticas públicas",
      "Formulação e verificação de hipóteses analíticas",
    ]);
  });

  it("keeps apart two sentences the notice runs together without a space", () => {
    const read = toReadableTopics({
      matrix: [],
      topicHeadings: [],
      topics: ["Documentação de projetos.Testes unitários", "Node.js e ASP.NET (Lei n.Federal)"],
    });

    expect(read.topics).toStrictEqual([
      "Documentação de projetos",
      "Testes unitários",
      "Node.js e ASP.NET (Lei n.Federal)",
    ]);
  });

  it("keeps an item and the one after it apart when they were read as one topic", () => {
    const read = toReadableTopics({
      matrix: [],
      topicHeadings: [
        {
          firstTopic: "1. Administração Pública: 1.1 Conceito, organização e princípios",
          name: "Direito Administrativo",
        },
      ],
      topics: [
        "1. Administração Pública: 1.1 Conceito, organização e princípios",
        "5 Poder Legislativo: 5.1 Processo legislativo: 5.1.1 Comissões",
        "2. Código Penal - Parte Especial. 2.1 Crimes contra a pessoa",
        "1.2 Princípios: legalidade, moralidade e publicidade",
        "3 Lei 8.112: 3.2 Regime disciplinar",
        "2. Mercado de Capitais (Lei nº 6.385/1976): 3. Sociedades limitadas",
        "4 Regra de três: 5 exemplos",
      ],
    });

    expect(read.topics).toStrictEqual([
      "1. Administração Pública",
      "1.1 Conceito, organização e princípios",
      "5 Poder Legislativo",
      "5.1 Processo legislativo",
      "5.1.1 Comissões",
      "2. Código Penal - Parte Especial",
      "2.1 Crimes contra a pessoa",
      "1.2 Princípios: legalidade, moralidade e publicidade",
      "3 Lei 8.112: 3.2 Regime disciplinar",
      "2. Mercado de Capitais (Lei nº 6.385/1976)",
      "3. Sociedades limitadas",
      "4 Regra de três: 5 exemplos",
    ]);

    expect(read.topicHeadings[0]?.firstTopic).toBe("1. Administração Pública");
  });
});
