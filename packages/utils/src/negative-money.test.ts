import { describe, expect, it } from "vitest";
import { repairNegativeMoney } from "./negative-money";

const AMOUNT = /\d(?:[\d.,\u00A0\u202F ]*\d)?/u;

function amountOf(text: string): string | undefined {
  return AMOUNT.exec(text)?.[0];
}

describe(repairNegativeMoney, () => {
  it.each([
    ["pt", "R$ -2.000,00", "-R$ 2.000,00"],
    ["en", "$-1,500", "-$1,500"],
    ["ja", "￥-1,235", "-￥1,235"],
    ["tr", "₺ −1.234,50", "−₺ 1.234,50"],
    ["pl", "zł -1 234,50", "-zł 1 234,50"],
    ["fr", "€ -1\u202F234,50", "-€ 1\u202F234,50"],
  ])(
    "puts the minus before the mark (%s), keeping %s's digits and separators",
    (_, text, fixed) => {
      const repaired = repairNegativeMoney({ text: `Saldo: ${text}.` });

      expect(repaired).toBe(`Saldo: ${fixed}.`);
      expect(amountOf(repaired)).toBe(amountOf(text));
    },
  );

  it("leaves amounts already signed before their mark, and minus signs that aren't money", () => {
    const text = "Saldo: -R$ 2.000,00; temperatura -3 °C; R$ 500,00.";

    expect(repairNegativeMoney({ text })).toBe(text);
  });

  it("keeps code as written, where a string may hold any text", () => {
    const text = 'Saldo: R$ -2,00 e `"$-5"`:\n```python\nprint("$-5")\n```';

    expect(repairNegativeMoney({ text })).toBe(
      'Saldo: -R$ 2,00 e `"$-5"`:\n```python\nprint("$-5")\n```',
    );
  });

  it.each([
    ["Solve $-3x = 12$.", "Solve $-3x = 12$."],
    ["$$-3x = 12$$", "$$-3x = 12$$"],
    ["The $C$-4 bond", "The $C$-4 bond"],
    ["Solve $-3x = 12$, then pay $-5.", "Solve $-3x = 12$, then pay -$5."],
    ["Pay $-5, then solve $-3x = 12$.", "Pay -$5, then solve $-3x = 12$."],
    ["Temperatures range over $-3$–5 degrees.", "Temperatures range over $-3$–5 degrees."],
    ["| a | b |\n| --- | --- |\n| $-40 | $-3x$ |", "| a | b |\n| --- | --- |\n| -$40 | $-3x$ |"],
  ])("keeps the minus inside a formula: %s", (text, fixed) => {
    expect(repairNegativeMoney({ text })).toBe(fixed);
  });

  it.each([
    ["De R$-200 para R$-300.", "De -R$200 para -R$300."],
    ["From US$-5 to US$-3.", "From -US$5 to -US$3."],
    ["A loss ($-40) or ($-30).", "A loss (-$40) or (-$30)."],
    ["A balance of R$-200 ($B < 0$).", "A balance of -R$200 ($B < 0$)."],
    ["From US$-5 (so **$p$** is negative).", "From -US$5 (so **$p$** is negative)."],
    ["De R$-200 para R$-300 e $-3x = 12$.", "De -R$200 para -R$300 e $-3x = 12$."],
  ])("repairs signed prices the player would read as a formula: %s", (text, fixed) => {
    expect(repairNegativeMoney({ text })).toBe(fixed);
  });
});
