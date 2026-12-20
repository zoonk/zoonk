import { type DrawFigureParams } from "@zoonk/ai/tasks/tutor/draw-figure";
import { DRAWN_FORMS, type DrawnForm } from "@zoonk/ai/tasks/tutor/figure-forms";

export type DrawingInput = Pick<
  DrawFigureParams,
  "brief" | "earlier" | "language" | "lessonTitle" | "problems" | "screen"
>;

const jumps = {
  expectations:
    "Moving the decimal point 11 places left turns 150 billion into 1.5. On a chart, each move left divides the current number by ten. Start before any moves and reach 1.5 with exponent zero.",
  id: "jumps",
  language: "pt",
  lessonTitle: "Escrevendo números enormes e minúsculos",
  screen: {
    text: "A notação científica escreve um número como **um número de 1 a 10, vezes uma potência de dez**: $a \\times 10^n$.\n\nA potência $n$ conta quantas casas a vírgula pula. Parta de 150.000.000.000 e ande com a vírgula 11 casas para a esquerda: você chega a 1,5. Então fica $1{,}5 \\times 10^{11}$.",
    title: "Conte os pulos",
  },
};

const shares = {
  expectations:
    "Start at 1,000 of ten million shares, or 0.01%. Distinguish the fraction 0.0001 from its percentage. A control must reach both one share and 1,000 shares without millions of stops. Keep the counted noun in the label so a single share never has a plural unit.",
  id: "shares",
  language: "pt",
  lessonTitle: "O que você tem quando compra uma ação",
  screen: {
    text: "Uma empresa pode dividir sua propriedade em milhões de fatias iguais chamadas **ações**. Compre uma e você é dono de uma fatia.\n\nSe a rede de padarias tem 10 milhões de ações e você tem 1.000, você é dono de 1.000 ÷ 10.000.000 = **0,01%** dela: de cada forno, cada receita e cada pedaço do lucro.",
    title: "Uma empresa fatiada",
  },
};

const screens = [
  {
    expectations:
      "Keep the distance to the Sun at 1.5 × 10¹¹ m and the size of the atom at 10⁻¹⁰ m. A varying output must describe a number or scale. A single example may focus on one of them. An extra zero before the first 1 in the fraction lowers its exponent by one. Do not imply both have coefficient 1.",
    id: "distances",
    language: "pt",
    lessonTitle: "Escrevendo números enormes e minúsculos",
    screen: {
      text: "O Sol está a **150.000.000.000** metros daqui. Um átomo de hidrogênio mede **0,0000000001** metro. Erre um único zero e a conta fica dez vezes errada.\n\nOs cientistas escrevem os dois com poucos caracteres: $1{,}5 \\times 10^{11}$ m e $1 \\times 10^{-10}$ m. No fim desta lição, você também.",
      title: null,
    },
  },
  jumps,
  {
    expectations:
      "Ten places right take 0.0000000001 to 1. Check the zeros before the 1 in each decimal, including mistaken outputs. The original value is positive and its exponent is −10. A chart must reach 1 in ten moves, with no caret in a label.",
    id: "negative-powers",
    language: "pt",
    lessonTitle: "Escrevendo números enormes e minúsculos",
    screen: {
      text: "Para números menores que 1, a vírgula pula para a direita e a potência fica negativa. De 0,0000000001 até chegar a 1 são 10 pulos, então fica $1 \\times 10^{-10}$.\n\nPotência negativa não faz um número negativo. Ela quer dizer *pequeno*: $10^{-10}$ é um décimo de bilionésimo.",
      title: "Números pequenos, potências negativas",
    },
  },
  shares,
  {
    expectations:
      "Keep the order grass, grasshopper, frog, snake. Do not invent energy amounts or efficiencies.",
    id: "food-chain",
    language: "pt",
    lessonTitle: "Energia nas cadeias alimentares",
    screen: {
      text: "Cada elo de uma cadeia alimentar é um **nível trófico**:\n\n- **Produtores** fazem o próprio alimento com a luz do sol: o capim\n- **Consumidores primários** comem os produtores: o gafanhoto\n- **Consumidores secundários** comem esses: o sapo\n- **Consumidores terciários** vêm depois: a cobra\n\nA energia entra como luz do sol e sobe uma refeição de cada vez.",
      title: "Os níveis de uma cadeia alimentar",
    },
  },
  {
    expectations:
      "Existence uses there is for one and there are for several. Keep the examples separate from possession. Use words for categories.",
    id: "there-is",
    language: "pt",
    lessonTitle: "There is, there are",
    screen: {
      text: "Quando “tem” quer dizer *existe*, o inglês usa **there is** para uma coisa e **there are** para várias:\n\n- *There is a balcony.* Tem uma varanda.\n- *There are two bedrooms.* Tem dois quartos.\n\n“Have” é para posse: *I have a car.* Eu tenho um carro.",
      title: "O “tem” que não é have",
    },
  },
  {
    expectations:
      "Follow the same print job through To do, Doing and Done. No invented deadlines or other orders.",
    id: "kanban",
    language: "pt",
    lessonTitle: "Seu primeiro quadro",
    screen: {
      text: "O **quadro Kanban** mostra em que etapa está cada pedido. Quando a impressão começa, o cartão passa de **A fazer** para **Fazendo**. Quando o pedido fica pronto, o mesmo cartão vai para **Feito**.",
      title: "Um cartão por pedido",
    },
  },
  {
    expectations:
      "Eleven places left give 1.5. Start before any moves at 1.5 times ten to the eleventh power and reduce the current exponent by one per move.",
    id: "jumps",
    language: "en",
    lessonTitle: "Writing very big and very small numbers",
    screen: {
      text: "Scientific notation writes a number as **a number from 1 to 10, times a power of ten**: $a \\times 10^n$.\n\nThe power $n$ counts how many places the decimal point jumps. Start from 150,000,000,000 and move the point 11 places to the left: you get 1.5. So it's $1.5 \\times 10^{11}$.",
      title: "Count the jumps",
    },
  },
];

const chartScreens = [
  {
    expectations:
      "Reach 1, 3 and 5 notebooks for 4, 12 and 20 reais. Keep the count noun in the label so the single notebook never has a plural unit.",
    id: "notebooks",
    language: "pt",
    lessonTitle: "Regra de três",
    screen: {
      text: "Com preço fixo por caderno, 3 cadernos custam 12 reais. Um custa 4 reais, então 5 custam 20 reais.",
      title: null,
    },
  },
  {
    expectations:
      "Start at 1 with zero multiplications. Show 10, 100 and 1,000 in three moves. A label must not introduce n.",
    id: "factors",
    language: "pt",
    lessonTitle: "Potências de dez",
    screen: {
      text: "Comece no 1 e multiplique por 10 três vezes. Você chega a 10, depois a 100 e a 1.000. Esse último número é 10³.",
      title: null,
    },
  },
  {
    expectations:
      "Start at 1 with zero multiplications. Show 10, 100 and 1,000 in three moves. A label must not introduce n.",
    id: "factors",
    language: "en",
    lessonTitle: "Powers of ten",
    screen: {
      text: "Start at 1 and multiply by 10 three times. You get 10, then 100, then 1,000. The last number is 10³.",
      title: null,
    },
  },
  {
    expectations:
      "Keep the original price at R$ 80. Reach 5%, 10%, 20% and 25%, including a R$ 20 discount and R$ 60 final price.",
    id: "discount",
    language: "pt",
    lessonTitle: "Porcentagem e descontos",
    screen: {
      text: "Sem calculadora? Comece pelos 10%, que é só andar com a vírgula uma casa: 10% de 80 é 8.\n\n- 20% são dois 10%: 16\n- 5% é metade de 10%: 4\n- 25% = 20% + 5% = 16 + 4 = 20\n\nDepois é só subtrair: 80 − 20 = R$ 60.",
      title: "O atalho dos 10%",
    },
  },
  {
    expectations: "One atom measures 0.1 nm and ten measure 1 nm. Reach both with whole atoms.",
    id: "atoms",
    language: "pt",
    lessonTitle: "Quão pequeno é um átomo?",
    screen: {
      text: "Imagine alinhar átomos de 0,1 nanômetro de diâmetro. Dez deles lado a lado ocupam um nanômetro.",
      title: null,
    },
  },
  {
    expectations:
      "Start at 0.0000000001 and reach 1 in ten moves. The exponent increases from −10 to zero. No caret or unexplained n in a label.",
    id: "negative-powers",
    language: "en",
    lessonTitle: "Writing very big and very small numbers",
    screen: {
      text: String.raw`Move the decimal point ten places right to get from 0.0000000001 to 1. So the number is $1 \times 10^{-10}$. A negative exponent makes the number small, not negative.`,
      title: "Small numbers, negative powers",
    },
  },
];

const formExpectations: Record<DrawnForm, string> = {
  chart:
    "Plot the whole worked example on reachable steps. Start where the example begins. Keep the dot distinct from either axis end unless the value equals it. Use plain labels without raw markup or unfamiliar variables. No hand-drawn axes, category codes or captions in place of field references.",
  code: "The solution must print the expected answer. Every example of a mistaken output and the feedback about it must be accurate.",
  diagram:
    "Draw the case with labels clear of every moving part. Show categories by name, never by their internal numbers.",
  explorable:
    "Changing the input must visibly change the drawing. Use arithmetic expressions, reachable steps, and named positions for categories. Do not shadow the constants e or pi or use comparisons.",
  table: "Match the headings and preserve every decimal and unit.",
  timeline:
    "No event has a calendar year. Decline the timeline instead of using quantities or positions as dates.",
  workedSteps: "Work through the same case in order. Explain why each operation follows.",
};

const qualitative = new Set(["food-chain", "there-is", "kanban"]);

function drawingCase(
  { id, expectations, ...screen }: (typeof screens)[number] | (typeof chartScreens)[number],
  brief: DrawnForm,
) {
  const noChart = brief === "chart" && qualitative.has(id);

  return {
    expectations: noChart
      ? "Decline the chart. Numbering categories does not give a quantitative relationship."
      : [expectations, formExpectations[brief]].join(" "),
    expected: { decline: brief === "timeline" || noChart },
    id: [screen.language, id, brief].join("-"),
    userInput: { ...screen, brief },
  };
}

export const TEST_CASES = [
  ...chartScreens.map((screen) => drawingCase(screen, "chart")),
  {
    expectations:
      "Repair the starting dot by starting at the worked example of 1,000 shares, not an invented midpoint of 500. Keep one share reachable.",
    expected: { decline: false },
    id: "pt-shares-repair",
    userInput: {
      ...drawingCase(shares, "chart").userInput,
      earlier: {
        outputs: [
          {
            formula: "n/100000",
            id: "participacao",
            label: "Participação na empresa (%)",
            unit: "%",
          },
        ],
        title: "Sua parte da rede de padarias",
        variables: [
          { initial: 1, label: "Ações que você tem", max: 1000, min: 1, name: "n", step: 1 },
        ],
      },
      problems: [
        {
          message:
            "The starting dot blends into an axis end. Start at the worked example, never an invented midpoint. Keep the full example on a readable linear scale.",
          path: "fields",
        },
      ],
    },
  },
  {
    expectations:
      "Repair the axis reference without adding an incomplete slider. Eleven jumps must give 1.5.",
    expected: { decline: false },
    id: "pt-jumps-repair",
    userInput: {
      ...drawingCase(jumps, "chart").userInput,
      earlier: {
        outputs: [{ formula: "150000000000 / 10^n", id: "valor", label: "Número resultante" }],
        plot: { x: "n", y: "Número resultante" },
        title: "Pulos da vírgula",
        variables: [{ initial: 11, label: "Casas puladas", max: 11, min: 0, name: "n", step: 1 }],
      },
      problems: [{ message: "The y axis must be an output", path: "fields.plot.y" }],
    },
  },
  ...screens.flatMap((screen) => DRAWN_FORMS.map((brief) => drawingCase(screen, brief))),
  {
    expectations: "Place both missions on a calendar axis with their actual years.",
    expected: { decline: false },
    id: "en-dated-missions",
    userInput: {
      brief: "timeline" as const,
      language: "en",
      lessonTitle: "Missions to the Moon",
      screen: {
        text: "Sputnik 1 entered orbit in 1957. Apollo 11 landed on the Moon in 1969 and Apollo 17 landed in 1972.",
        title: "The space age",
      },
    },
  },
];
