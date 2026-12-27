/* oxlint-disable no-magic-numbers -- Preview content is literal lesson data. */
import { type PreviewTool, choice, explained } from "./preview-tool";

const CO2_RECORD = { publisher: "NOAA", title: "Mauna Loa CO₂ record", year: 2024 };

/** Charts, maps, orders and models, each on a case a beginner knows. */
export const caseTools: Record<string, PreviewTool> = {
  chartReader: {
    bridge: [
      "O ar está mudando",
      "Uma estação no Havaí mede o CO₂ do ar há mais de 60 anos. Vamos comparar quanto ele subiu em dois períodos de dez anos.",
    ],
    content: {
      check: {
        ...choice("Quanto o CO₂ subiu de 2010 a 2020?", [
          ["24 ppm", "Foi de 390 para 414 ppm.", 24],
          ["9 ppm", "Essa é a subida de 1960 a 1970.", 9],
          ["50 ppm", "A linha sobe 24 ppm nesses dez anos, menos da metade disso.", 50],
        ]),
        output: "late",
      },
      data: { source: CO2_RECORD },
      fields: {
        points: [
          { x: 1960, y: 317 },
          { x: 1970, y: 326 },
          { x: 1980, y: 339 },
          { x: 1990, y: 354 },
          { x: 2000, y: 370 },
          { x: 2010, y: 390 },
          { x: 2020, y: 414 },
        ],
        spans: [
          { from: 1960, id: "early", label: "1960 a 1970", to: 1970 },
          { from: 2010, id: "late", label: "2010 a 2020", to: 2020 },
        ],
        statistic: "change",
        xLabel: "Ano",
        yLabel: "CO₂ (ppm)",
      },
      prompt: "Meça a subida.",
      template: "chartReader",
    },
    hints: ["Toque em um período.", "Compare o começo e o fim do período."],
    label: "Chart reader",
  },
  findError: {
    bridge: [
      "A blusa em promoção",
      "Uma loja subiu o preço da blusa 20% e depois deu 20% de desconto. Ela diz que o preço voltou ao que era. Vamos conferir a conta.",
    ],
    content: {
      check: explained("20% de R$ 120 é R$ 24, mais do que os R$ 20 que a blusa tinha subido."),
      fields: {
        correction: "120 × 0,8 = 96, e não 100.",
        errorStepId: "s2",
        problem: "Uma blusa de R$ 100 sobe 20%. Depois, ganha 20% de desconto.",
        steps: [
          { expression: "100 * 1.2", id: "s1", result: 120, text: "Sobe 20%: 100 × 1,2 = 120" },
          { expression: "120 * 0.8", id: "s2", result: 100, text: "Desce 20%: 120 × 0,8 = 100" },
          { id: "s3", text: "A blusa volta a custar R$ 100." },
        ],
        why: "O desconto é sobre um preço maior.",
      },
      prompt: "Toque no passo errado.",
      template: "findError",
    },
    hints: ["Toque em um passo.", "Faça a conta de cada linha."],
    label: "Find the error",
  },
  formulaModel: {
    bridge: [
      "O café da esquina",
      "Um carrinho vende café. Quanto mais caro o copo, menos gente compra. Vamos achar o preço que dá R$ 1.500 de lucro no mês.",
    ],
    content: {
      check: {
        answer: 1500,
        explanation:
          "A R$ 4, o carrinho vende 1.000 cafés e ganha R$ 3 em cada um. Tirando R$ 1.500 de custos, sobram R$ 1.500.",
        inputs: [{ name: "price", value: 4 }],
        kind: "numeric",
        output: "profit",
        question: "Mude o preço até o lucro chegar a R$ 1.500.",
        tolerance: { kind: "absolute", value: 0.01 },
        unit: "R$",
      },
      fields: {
        outputs: [
          {
            formula: "(price - 1) * (2000 - 250 * price) - 1500",
            id: "profit",
            label: "Lucro do mês",
            unit: "R$",
          },
        ],
        title: "Carrinho de café",
        variables: [
          {
            initial: 2,
            label: "Preço do copo",
            max: 5,
            min: 2,
            name: "price",
            step: 0.5,
            unit: "R$",
          },
        ],
      },
      prompt: "Ache o preço do café.",
      template: "formulaModel",
    },
    hints: ["Arraste a bolinha do preço.", "Veja se o lucro sobe ou desce."],
    label: "Formula model",
  },
  mapExplorer: {
    bridge: [
      "Procure pelo mar",
      "O Brasil ocupa boa parte da costa leste da América do Sul. Vamos achar o país pela forma da costa.",
    ],
    content: {
      check: explained("O Brasil fica no leste da América do Sul, de frente para o Atlântico."),
      fields: { baseMapId: "americas", places: [], target: { count: 1, ids: ["BR"] } },
      prompt: "Toque no Brasil.",
      template: "mapExplorer",
    },
    hints: ["Toque em um país para marcar.", "Siga a costa leste da América do Sul."],
    label: "Map",
  },
  mapExplorerClues: {
    bridge: [
      "Londres, 1854",
      "O cólera matou centenas de pessoas em poucos dias. Um médico marcou no mapa onde elas moravam. Vamos seguir as pistas dele.",
    ],
    content: {
      check: choice("O que protegeu a cervejaria e o asilo?", [
        [
          "A água deles vinha de outro poço",
          "Os dois tinham poço próprio, e ninguém bebia da bomba.",
        ],
        [
          "O ar dos prédios era mais limpo",
          "Todos ali respiravam o mesmo ar. A água é que mudava.",
        ],
      ]),
      data: { source: { title: "On the Mode of Communication of Cholera", year: 1855 } },
      fields: {
        baseMapId: "london-1854",
        places: [
          {
            id: "pump",
            label: "Bomba da Broad Street",
            latitude: 51.51334,
            longitude: -0.13667,
            reveals: "A maior parte das mortes foi perto desta bomba de água.",
          },
          {
            id: "brewery",
            label: "Cervejaria",
            latitude: 51.51348,
            longitude: -0.1358,
            reveals:
              "Mais de 70 pessoas trabalhavam aqui e nenhuma morreu. A cervejaria tinha poço próprio.",
          },
          {
            id: "workhouse",
            label: "Asilo da Poland Street",
            latitude: 51.5149,
            longitude: -0.137,
            reveals: "535 pessoas moravam aqui e só 5 morreram. O asilo tinha poço próprio.",
          },
        ],
      },
      prompt: "Siga as pistas no mapa.",
      template: "mapExplorer",
    },
    hints: ["Toque em um ponto do mapa.", "De onde vinha a água de cada lugar?"],
    label: "Map with clues",
  },
  matchPairs: {
    bridge: [
      "Quem faz o quê",
      "Numa pizzaria, cada um tem a sua parte. No neurônio também. Vamos ligar cada parte dele ao que ela faz.",
    ],
    content: {
      check: explained("O sinal entra pelos dendritos, é somado no corpo e sai pelo axônio."),
      fields: {
        pairs: [
          { id: "a", left: "Dendritos", right: "Recebem os sinais" },
          { id: "b", left: "Corpo", right: "Soma os sinais" },
          { id: "c", left: "Axônio", right: "Leva o sinal adiante" },
        ],
      },
      prompt: "Ligue cada parte ao que faz.",
      template: "matchPairs",
    },
    hints: ["Toque em uma parte e no que ela faz.", "Por onde o sinal entra?"],
    label: "Match pairs",
  },
  processOrder: {
    bridge: [
      "Pão de casa",
      "Para o pão crescer, cada passo prepara o próximo. Vamos montar a receita na ordem certa.",
    ],
    content: {
      check: explained(
        "O fermento precisa de tempo com a massa antes do calor do forno, que o mata.",
      ),
      fields: {
        steps: [
          { icon: "droplets", id: "mix", text: "Misturar farinha, água e fermento" },
          {
            icon: "refresh-cw",
            id: "knead",
            text: "Sovar a massa",
            why: "Só dá para sovar a massa já misturada.",
          },
          {
            icon: "clock",
            id: "rest",
            text: "Deixar a massa crescer",
            why: "Sovada, a massa segura o gás do fermento.",
          },
          {
            icon: "flame",
            id: "bake",
            text: "Assar o pão",
            why: "O calor mata o fermento, então a massa cresce antes.",
          },
        ],
      },
      prompt: "Ponha a receita em ordem.",
      template: "processOrder",
    },
    hints: ["Arraste um passo.", "O que não dá para fazer sem massa pronta?"],
    label: "Order",
  },
  timeline: {
    bridge: [
      "Quem é mais antigo?",
      "Cleópatra, as pirâmides e a ida à Lua cabem na mesma linha do tempo. Vamos ver quem ficou perto de quem.",
    ],
    content: {
      check: explained("Cleópatra viveu mais perto da ida à Lua do que da construção da pirâmide."),
      fields: {
        anchors: [{ label: "Grande Pirâmide", year: -2560 }],
        end: 2000,
        events: [
          { id: "moon", label: "Ida à Lua", year: 1969 },
          { id: "cleo", label: "Cleópatra", year: -51 },
        ],
        start: -3000,
      },
      prompt: "Ponha cada um no seu tempo.",
      template: "timeline",
    },
    hints: ["Arraste o nome pela linha.", "Cleópatra viveu pouco antes do ano 1."],
    label: "Timeline",
  },
};
