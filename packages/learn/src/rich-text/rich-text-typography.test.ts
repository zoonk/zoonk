import { formatMoney } from "@zoonk/utils/math-answer";
import { describe, expect, it } from "vitest";
import { typesetNumbers, typesetProse } from "./rich-text-typography";

const NBSP = "\u00A0";

describe(typesetNumbers, () => {
  it("leaves a postal code alone after its label or a state's code", () => {
    const text =
      "Write to San Francisco, CA 94103, ZIP code 94103, PLZ 10115 or code postal 75001.";

    expect(typesetNumbers({ locale: "en", text })).toBe(text.replace("10115 or", `10115${NBSP}or`));

    expect(typesetNumbers({ locale: "en", text: "CA has 39000 schools." })).toBe(
      `CA has 39,000${NBSP}schools.`,
    );

    expect(typesetNumbers({ locale: "en", text: "The UK 12000 and NO 50000 counts." })).toBe(
      `The UK 12,000${NBSP}and NO 50,000${NBSP}counts.`,
    );
  });

  it("breaks a short calculation only before its equals sign", () => {
    expect(
      typesetNumbers({ locale: "pt", text: "Dois passos: 2 × 2 = 4. Por isso log₂ 4 = −2." }),
    ).toBe(`Dois passos: 2${NBSP}×${NBSP}2 =${NBSP}4. Por isso log₂${NBSP}4 =${NBSP}−2.`);

    expect(typesetNumbers({ locale: "pt", text: "(R$ 80 − R$ 20) = R$ 60" })).toBe(
      `(${formatMoney({ currency: "BRL", locale: "pt", value: 80 })}${NBSP}−${NBSP}${formatMoney({ currency: "BRL", locale: "pt", value: 20 })}) =${NBSP}${formatMoney({ currency: "BRL", locale: "pt", value: 60 })}`,
    );
  });

  it("leaves a long calculation room to break", () => {
    expect(typesetNumbers({ locale: "en", text: "14 + 18 + 12 + 16 + 20 = 80" })).toBe(
      `14 + 18 + 12 + 16 + 20 =${NBSP}80`,
    );
  });

  it("keeps digits as written in decimals, codes and years", () => {
    const text = "1,5 mais 12345,67 no CEP 01310-100 em 2026 com 5 pessoas e ID 123456789a";

    expect(typesetNumbers({ locale: "pt", text })).toBe(
      `1,5${NBSP}mais 12345,67${NBSP}no CEP 01310-100${NBSP}em 2026${NBSP}com 5${NBSP}pessoas e ID 123456789a`,
    );
  });
});

describe(typesetProse, () => {
  it("keeps a money sign with an amount the next segment starts with, and leaves math alone", () => {
    const segments = [
      { kind: "text", text: "It costs R$ " },
      { kind: "bold", text: "80" },
      { kind: "text", text: ", or " },
      { kind: "math", text: "R$ 2" },
    ] as const;

    expect(
      typesetProse({ locale: "en", segments, typeset: (text) => text }).map(({ text }) => text),
    ).toStrictEqual(["It costs R$", "80", ", or ", "R$ 2"]);
  });
});

describe("typesetting numbers without grouping", () => {
  it("writes a question's money as its answer does, the no-break space it keeps included", () => {
    expect(
      typesetNumbers({ group: false, locale: "en", text: `15% of R$${NBSP}80 is R$ 12.` }),
    ).toBe(`15% of R$80${NBSP}is R$12.`);

    expect(typesetNumbers({ group: false, locale: "pt", text: `custa R$${NBSP}80` })).toBe(
      `custa ${formatMoney({ currency: "BRL", locale: "pt", value: 80 })}`,
    );
  });

  it("keeps a sign or a percent written after its amount on the amount's line", () => {
    expect(typesetNumbers({ group: false, locale: "pt", text: "custa 96,00 € ou 40 %" })).toBe(
      `custa 96,00${NBSP}€ ou 40${NBSP}%`,
    );
  });

  it("keeps the groups of a quantity together without joining separate numbers", () => {
    expect(
      typesetNumbers({
        group: false,
        locale: "pt",
        text: "1 200 litros, 12 345 678, 1 20, 2025 300",
      }),
    ).toBe(`1${NBSP}200${NBSP}litros, 12${NBSP}345${NBSP}678, 1 20, 2025 300`);
  });

  it("leaves a question's other digits as written", () => {
    const text = "ZIP 94103, ID 120045 and 12000 people";

    expect(typesetNumbers({ group: false, locale: "en", text })).toBe(
      `ZIP 94103, ID 120045${NBSP}and 12000${NBSP}people`,
    );
  });
});
