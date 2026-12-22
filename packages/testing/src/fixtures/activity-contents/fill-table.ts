/* oxlint-disable no-magic-numbers -- Fixture amounts are in centavos. */
function amount(id: string, label: string, minor: number) {
  return { id, label, value: { kind: "amount", minor, unit: "R$" } };
}

function name(id: string, text: string) {
  return { id, label: "", value: { kind: "label", text } };
}

function date(id: string, label: string, day: string) {
  return { id, label, value: { day, kind: "date" } };
}

function chips(...ids: string[]) {
  return ids.map((id) => ({ fact: id, id }));
}

function columns(...labels: string[]) {
  return labels.map((given, index) => ({ header: { given }, id: String(index) }));
}

function entry(chip: string) {
  return { cell: chip, chip };
}

function practice(title: string, text: string, hint: string) {
  return {
    bridge: { text, title },
    hints: [{ text: "Escolha uma célula e depois um valor." }, { text: hint }],
  };
}

export const purchases = {
  check: { explanation: "Cada linha reúne um gasto de hoje e seu valor.", kind: "interaction" },
  fields: {
    chips: chips("a", "b", "c", "d", "e", "f"),
    columns: columns("Item", "Valor (R$)"),
    rowOrder: "any",
    rows: [
      { cells: { "0": entry("b"), "1": entry("a") }, id: "first" },
      { cells: { "0": entry("f"), "1": entry("e") }, id: "second" },
    ],
    source: {
      facts: [
        amount("a", "Hoje", 4700),
        name("b", "Mercado"),
        amount("c", "Ontem", 1100),
        name("d", "Ônibus"),
        amount("e", "Hoje", 2300),
        name("f", "Farmácia"),
      ],
      title: "",
    },
    spreadsheet: true,
  },
  practice: practice(
    "Tabelas no Excel",
    "Você guardou três notas. Vamos organizar as compras de hoje.",
    "Confira o dia de cada compra.",
  ),
  prompt: "Anote os gastos de hoje na planilha.",
  template: "fillTable",
};

export const receipt = {
  check: {
    explanation: "Parte do dinheiro voltou como troco. Registre só o que gastou.",
    kind: "interaction",
  },
  fields: {
    chips: [
      ...chips("today", "date", "total", "cash", "change"),
      { id: "pharmacy", label: "Farmácia" },
      { id: "market", label: "Mercado" },
    ],
    columns: columns("Data", "Descrição", "Valor (R$)"),
    rowOrder: "fixed",
    rows: [
      { cells: { "0": entry("date"), "1": entry("market"), "2": entry("total") }, id: "record" },
    ],
    source: {
      facts: [
        date("today", "Hoje", "2026-09-23"),
        date("date", "", "2026-09-22"),
        amount("total", "Total", 12_470),
        amount("cash", "Dinheiro", 15_000),
        amount("change", "Troco", 2530),
      ],
      title: "Supermercado",
    },
  },
  practice: practice(
    "Registro de gastos",
    "Você encontrou uma nota de supermercado. Vamos registrar o gasto.",
    "Confira a data da nota e o troco.",
  ),
  prompt: "Registre a compra no caderno.",
  template: "fillTable",
};
export const budget = {
  check: { explanation: "As contas somam R$ 2.100.", kind: "interaction" },
  fields: {
    chips: chips("food", "bus", "rent"),
    columns: columns("Moradia", "Transporte"),
    rowOrder: "fixed",
    rows: [
      { cells: { "0": entry("rent"), "1": entry("bus") }, id: "expenses" },
      {
        cells: {
          "0": { given: { kind: "label", text: "Alimentação" } },
          "1": { given: { kind: "label", text: "Sobra" } },
        },
        id: "more",
      },
      {
        cells: {
          "0": entry("food"),
          "1": { cell: "balance", sum: { add: ["pay"], subtract: ["food", "bus", "rent"] } },
        },
        id: "balance",
      },
    ],
    source: {
      facts: [
        amount("pay", "Salário deste mês", 300_000),
        amount("food", "Comida", 65_000),
        amount("bus", "Ônibus", 25_000),
        amount("rent", "Aluguel", 120_000),
      ],
      title: "",
    },
  },
  practice: practice(
    "Orçamento mensal simples",
    "Você recebeu o salário e já pagou as três contas do mês.",
    "Some as contas antes de descontá-las do salário.",
  ),
  prompt: "Calcule a sobra do salário.",
  template: "fillTable",
};
