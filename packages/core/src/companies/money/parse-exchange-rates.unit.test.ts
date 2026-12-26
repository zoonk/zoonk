import { describe, expect, it } from "vitest";
import { parseExchangeRates } from "./parse-exchange-rates";

function file(cubes: string) {
  return `<gesmes:Envelope><Cube><Cube time='2026-12-23'>${cubes}</Cube></Cube></gesmes:Envelope>`;
}

const DOLLAR = "<Cube currency='USD' rate='1.25'/>";
const OTHERS = "<Cube currency='BRL' rate='6.25'/><Cube currency='GBP' rate='0.8'/>";
const PESO = "<Cube currency='MXN' rate='25'/>";

describe(parseExchangeRates, () => {
  it("turns the bank's rates for a euro into rates for a dollar", () => {
    expect(parseExchangeRates(file(DOLLAR + OTHERS + PESO))).toStrictEqual({
      day: "2026-12-23",
      rates: [
        { currency: "usd", perDollar: 1 },
        { currency: "brl", perDollar: 5 },
        { currency: "eur", perDollar: 0.8 },
        { currency: "gbp", perDollar: 0.64 },
        { currency: "mxn", perDollar: 20 },
      ],
    });
  });

  it.each([
    ["a currency we bill in is gone", file(DOLLAR + OTHERS)],
    ["a rate is zero", file(`${DOLLAR + OTHERS}<Cube currency='MXN' rate='0'/>`)],
    ["the bank sent a page instead", "<html><body>Maintenance</body></html>"],
  ])("refuses the file when %s, so no bill uses a wrong rate", (_, xml) => {
    expect(() => parseExchangeRates(xml)).toThrow("The central bank's file has no");
  });
});
