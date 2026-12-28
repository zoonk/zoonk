/* oxlint-disable no-magic-numbers -- Preview content is literal lesson data. */
import { type PreviewTool, explained } from "./preview-tool";

/** Programs, queries and patterns, each on a case a beginner knows. */
export const codeTools: Record<string, PreviewTool> = {
  codeRunner: {
    bridge: [
      "Os gritos da festa",
      "Na festa, todo mundo grita “É pique!” cinco vezes. Este programa ainda grita pouco. Vamos mudar uma linha dele.",
    ],
    content: {
      check: explained("range(5) dá cinco voltas, e cada volta escreve um grito."),
      fields: {
        editableLines: [1],
        expectedOutput: "É pique!\nÉ pique!\nÉ pique!\nÉ pique!\nÉ pique!",
        language: "python",
        mistakes: [
          {
            feedback: "range(4) dá só quatro voltas.",
            output: "É pique!\nÉ pique!\nÉ pique!\nÉ pique!",
          },
        ],
        solution: 'for i in range(5):\n    print("É pique!")',
        starterCode: 'for i in range(3):\n    print("É pique!")',
      },
      prompt: "Faça o programa gritar 5 vezes.",
      template: "codeRunner",
    },
    hints: ["Toque na linha 1 e mude o número.", "O número diz quantas voltas o programa dá."],
    label: "Code runner",
  },
  codeTracer: {
    bridge: [
      "O caixa da padaria",
      "Este programa soma o preço de cada pão do cliente. Vamos andar por ele uma linha de cada vez e ver o total mudar.",
    ],
    content: {
      check: explained("Cada volta soma o preço da vez: 3, depois 4, depois 2."),
      fields: {
        code: "total = 0\nfor preco in [3, 4, 2]:\n    total = total + preco\nprint(total)",
        language: "python",
        pauses: [
          {
            options: [
              { id: "a", text: "4" },
              { id: "b", text: "7" },
              { id: "c", text: "9" },
            ],
            question: "Quanto vai ficar o total depois desta linha?",
            step: 4,
            variable: "total",
          },
        ],
        trace: [
          { line: 1, values: [{ name: "total", value: 0 }] },
          { line: 2, values: [{ name: "preco", value: 3 }] },
          { line: 3, values: [{ name: "total", value: 3 }] },
          { line: 2, values: [{ name: "preco", value: 4 }] },
          { line: 3, values: [{ name: "total", value: 7 }] },
          { line: 2, values: [{ name: "preco", value: 2 }] },
          { line: 3, values: [{ name: "total", value: 9 }] },
        ],
        watch: ["preco", "total"],
      },
      prompt: "Siga o programa e diga o total.",
      template: "codeTracer",
    },
    hints: ["Avance uma linha.", "Some o preço da vez ao total."],
    label: "Code tracer",
  },
  patternTester: {
    bridge: [
      "Placas no estacionamento",
      "Um portão só abre para placas de carro. Vamos escrever o padrão que ele usa: três letras e quatro números.",
    ],
    content: {
      check: explained(
        "[A-Z]{3} são três letras e [0-9]{4} são quatro números. ^ e $ não deixam sobrar nada.",
      ),
      fields: {
        hints: [{ hint: "Diga onde o texto termina.", mistake: "Aceita números a mais" }],
        mode: "regex",
        shouldMatch: ["ABC1234", "KLM9087"],
        shouldNotMatch: ["ABC123", "ABC12345", "1234ABC"],
        solution: "^[A-Z]{3}[0-9]{4}$",
        task: "Aceite placas com três letras e quatro números, como ABC1234.",
      },
      prompt: "Escreva o padrão da placa.",
      template: "patternTester",
    },
    hints: ["Escreva no campo e veja o que passa.", "[A-Z] é uma letra e {3} repete três vezes."],
    label: "Pattern",
  },
  patternTesterFormula: {
    bridge: [
      "Cinco kits com frete",
      "Cada kit custa p reais, mais R$ 2 de frete. Vamos escrever a conta de cinco kits.",
    ],
    content: {
      check: explained("Cada kit custa p + 2, e cinco kits custam 5(p + 2)."),
      fields: {
        examples: [
          { inputs: [{ name: "p", value: 3 }], output: 25 },
          { inputs: [{ name: "p", value: 8 }], output: 50 },
          { inputs: [{ name: "p", value: 10 }], output: 60 },
        ],
        hints: [{ hint: "Some o frete em cada kit primeiro.", mistake: "Frete somado uma vez só" }],
        mode: "formula",
        solution: "5(p + 2)",
        task: "Um kit custa p reais mais R$ 2 de frete. Quanto custam cinco kits?",
        tolerance: { kind: "absolute", value: 0 },
      },
      prompt: "Escreva a conta.",
      template: "patternTester",
    },
    hints: ["Use p no lugar do preço.", "O frete é cobrado em cada kit."],
    label: "Formula",
  },
  sqlPlayground: {
    bridge: [
      "As vendas da padaria",
      "A dona quer saber o que mais vende. As vendas do dia estão numa tabela. Vamos pedir ao banco de dados só as que passam de 20 unidades.",
    ],
    content: {
      check: explained("WHERE deixa passar só as linhas em que a quantidade é maior que 20."),
      data: { isExample: true },
      fields: {
        expected: {
          columns: ["produto", "quantidade"],
          orderMatters: false,
          rows: [
            ["pão francês", 90],
            ["café", 41],
          ],
        },
        mistakes: [
          { feedback: "Com < vêm as linhas menores que 20.", mistake: "Usou < em vez de >" },
        ],
        solution: "SELECT produto, quantidade FROM vendas WHERE quantidade > 20;",
        tables: [
          {
            columns: [
              { name: "produto", type: "text" },
              { name: "quantidade", type: "integer" },
            ],
            name: "vendas",
            rows: [
              ["pão francês", 90],
              ["café", 41],
              ["bolo", 12],
              ["suco", 8],
            ],
          },
        ],
      },
      prompt: "Quais produtos venderam mais de 20?",
      template: "sqlPlayground",
    },
    hints: ["Comece com SELECT e o nome das colunas.", "WHERE escolhe as linhas."],
    label: "SQL",
  },
};
