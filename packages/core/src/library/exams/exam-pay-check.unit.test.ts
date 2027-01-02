import { describe, expect, it } from "vitest";
import { checkExamPay } from "./exam-pay-check";

const NOTICE = [
  "3.1. Os cargos e a remuneração inicial estão na tabela abaixo:",
  "| Cargo | Requisitos | Remuneração Inicial | Vagas |",
  "| Auditor-Fiscal da Receita | Diploma de nível superior | R$ 22.921,71 | 30 |",
  "| Analista-Tributário da Receita | Diploma de nível superior | R$ 12.735,99 | 116 |",
  "4.1. A taxa de inscrição será de R$ 230,00 (duzentos e trinta reais).",
].join("\n");

function check({
  amount = 22_921.71,
  currency = "BRL",
  language = "pt",
  passage,
  text = NOTICE,
}: {
  amount?: number;
  currency?: string;
  language?: string;
  passage: string;
  text?: string;
}) {
  return checkExamPay({
    finding: { amount, currency, passage, per: "month" },
    language,
    texts: [
      { sourceId: "scan", text: null },
      { sourceId: "notice", text },
    ],
  });
}

describe(checkExamPay, () => {
  it("keeps the pay of a job's own row, with the document that states it", () => {
    const passage = "Auditor-Fiscal da Receita … R$ 22.921,71";

    expect(check({ passage })).toStrictEqual({
      amount: 22_921.71,
      citation: { passage, sourceId: "notice" },
      currency: "BRL",
      per: "month",
    });
  });

  it.each([
    ["another job's row", { passage: "Analista-Tributário da Receita … R$ 22.921,71" }],
    ["a quote the notice doesn't hold", { passage: "Auditor-Fiscal do Estado | R$ 22.921,71" }],
    ["an amount the quote doesn't state", { amount: 23_000, passage: "R$ 22.921,71 | 30 |" }],
    ["a number cut short", { amount: 22_921, passage: "nível superior | R$ 22.921" }],
    ["a number that isn't money", { amount: 30, passage: "superior | R$ 22.921,71 | 30 |" }],
    ["another currency", { currency: "USD", passage: "superior | R$ 22.921,71 | 30 |" }],
    ["the end of another currency's mark", { currency: "USD", passage: "$ 22.921,71 | 30 |" }],
    ["a currency the notice doesn't write", { passage: "superior | BRL 22.921,71 | 30 |" }],
    [
      "thousands cut at the space that sets them apart",
      { amount: 25, currency: "EUR", passage: "Salaire : € 25", text: "Salaire : € 25 000 brut" },
    ],
    [
      "a code only the notice uses, which a phone can't show an amount in",
      { amount: 8000, currency: "RMB", passage: "RMB 8,000", text: "Salary: RMB 8,000" },
    ],
  ])("drops %s", (_case, input) => {
    expect(check(input)).toBeNull();
  });

  it.each([
    { amount: 40_480, currency: "USD", language: "en", text: "minimum salary is $40,480 a year" },
    { amount: 44.91, currency: "USD", language: "en", text: "minimum salary is $44.91 per hour" },
    {
      amount: 123_100,
      currency: "INR",
      language: "en",
      text: "Initial pay of Rs. 1,23,100/- a month",
    },
    { amount: 2300, currency: "EUR", language: "de", text: "Anfangsgehalt: 2.300 € brutto" },
    { amount: 9500, currency: "PLN", language: "pl", text: "wynagrodzenie 9 500,00 zł brutto" },
  ])("reads $text", ({ text, ...input }) => {
    expect(check({ ...input, passage: text, text })).toMatchObject({ amount: input.amount });
  });
});
