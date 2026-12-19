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
});
