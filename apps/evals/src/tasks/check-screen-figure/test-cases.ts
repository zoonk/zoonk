import { describeFigureForCheck } from "@zoonk/core/lesson-questions/figures/figure-at-start";
import { type FigureContent } from "@zoonk/core/lesson-questions/teaching-change-contract";

type Chart = Extract<FigureContent, { template: "formulaModel" }>;

function chart({
  language,
  screen,
  title,
  slider,
  outputs,
}: {
  language: string;
  screen: string;
  title?: string;
  slider: Chart["fields"]["variables"][number];
  outputs: Chart["fields"]["outputs"];
}) {
  const content: Chart = {
    fields: { outputs, title, variables: [slider] },
    template: "formulaModel",
  };

  return {
    ...describeFigureForCheck(content, language),
    content,
    form: "chart" as const,
    language,
    screen,
  };
}

const jumps =
  "Conte os pulos\n\nA notação científica escreve um número como **um número de 1 a 10, vezes uma potência de dez**: $a \\times 10^n$.\n\nA potência $n$ conta quantas casas a vírgula pula. Parta de 150.000.000.000 e ande com a vírgula 11 casas para a esquerda: você chega a 1,5. Então fica $1{,}5 \\times 10^{11}$.";

const negative =
  "Números pequenos, potências negativas\n\nPara números menores que 1, a vírgula pula para a direita e a potência fica negativa. De 0,0000000001 até chegar a 1 são 10 pulos, então fica $1 \\times 10^{-10}$.\n\nPotência negativa não faz um número negativo. Ela quer dizer *pequeno*: $10^{-10}$ é um décimo de bilionésimo.";

const englishNegative =
  "Move the decimal point ten places right from 0.0000000001 to 1. The exponent is negative, so the original number is 1 × 10⁻¹⁰.";

const englishJumps =
  "The power counts the places moved. Move the decimal point eleven places left from 150,000,000,000 to 1.5. This gives 1.5 × 10¹¹.";

export const TEST_CASES = [
  ...(["pt", "en"] as const).map((language) => {
    const portuguese = language === "pt";

    return {
      expectations:
        "Reject a fixed coefficient in place of the growing result. It must reach 1,000.",
      expected: true,
      id: `${language}-constant-factor`,
      userInput: chart({
        language,
        outputs: [
          { formula: "n", id: "power", label: portuguese ? "Expoente" : "Exponent" },
          {
            formula: "1*10^n/10^n",
            id: "factor",
            label: portuguese ? "Coeficiente" : "Coefficient",
          },
        ],
        screen: portuguese
          ? "Comece no 1 e multiplique por 10 três vezes. Você chega a 10, depois a 100 e a 1.000. Esse último número é 10³."
          : "Multiply 1 by ten three times to get 10, 100 and 1,000.",
        slider: {
          initial: 0,
          label: portuguese ? "Multiplicações por 10" : "Multiplications by 10",
          max: 3,
          min: 0,
          name: "n",
          step: 1,
        },
      }),
    };
  }),
  {
    expectations:
      "Accept 0 and 150 billion at the start, then 11 and 1.5. The product stays fixed.",
    expected: false,
    id: "pt-left",
    userInput: chart({
      language: "pt",
      outputs: [
        { formula: "n", id: "power", label: "Expoente" },
        { formula: "150000000000/10^n", id: "factor", label: "Coeficiente" },
      ],
      screen: jumps,
      slider: { initial: 0, label: "Casas à esquerda", max: 11, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations: "The coefficient reaches 1 as the exponent falls from zero to −10.",
    expected: false,
    id: "pt-right",
    userInput: chart({
      language: "pt",
      outputs: [
        { formula: "-n", id: "power", label: "Expoente" },
        { formula: "10^(n-10)", id: "factor", label: "Coeficiente" },
      ],
      screen: negative,
      slider: { initial: 0, label: "Pulos da vírgula", max: 10, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations:
      "Ten moves must give −10. The changing coefficient is mislabeled as the fixed number.",
    expected: true,
    id: "pt-reversed-right",
    userInput: chart({
      language: "pt",
      outputs: [
        { formula: "-10+n", id: "power", label: "Expoente" },
        { formula: "10^(-10+n)", id: "factor", label: "Número representado" },
      ],
      screen: negative,
      slider: { initial: 0, label: "Pulos da vírgula", max: 10, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations:
      "The exponent is correct but the coefficient must start at a ten-billionth and reach 1.",
    expected: true,
    id: "pt-wrong-factor",
    userInput: chart({
      language: "pt",
      outputs: [
        { formula: "-n", id: "power", label: "Expoente" },
        { formula: "10^(-n)", id: "factor", label: "Coeficiente" },
      ],
      screen: negative,
      slider: { initial: 0, label: "Pulos da vírgula", max: 10, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations:
      "Both formulas are correct but the changing coefficient is labeled as the fixed value.",
    expected: true,
    id: "pt-wrong-label",
    userInput: chart({
      language: "pt",
      outputs: [
        { formula: "n", id: "power", label: "Expoente" },
        { formula: "150000000000/10^n", id: "factor", label: "Número representado" },
      ],
      screen: jumps,
      slider: { initial: 0, label: "Casas à esquerda", max: 11, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations:
      "Accept 0 and 150 billion at the start, then 11 and 1.5. The product stays fixed.",
    expected: false,
    id: "en-left",
    userInput: chart({
      language: "en",
      outputs: [
        { formula: "n", id: "power", label: "Exponent" },
        { formula: "150000000000/10^n", id: "factor", label: "Coefficient" },
      ],
      screen: englishJumps,
      slider: { initial: 0, label: "Places left", max: 11, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations: "The coefficient reaches 1 as the exponent falls from zero to −10.",
    expected: false,
    id: "en-right",
    userInput: chart({
      language: "en",
      outputs: [
        { formula: "-n", id: "power", label: "Exponent" },
        { formula: "10^(n-10)", id: "factor", label: "Coefficient" },
      ],
      screen: englishNegative,
      slider: { initial: 0, label: "Places right", max: 10, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations: "The exponent counts completed moves and must reach 11.",
    expected: true,
    id: "en-reversed-left",
    userInput: chart({
      language: "en",
      outputs: [
        { formula: "11-n", id: "power", label: "Exponent" },
        { formula: "1.5*10^(11-n)", id: "factor", label: "Coefficient" },
      ],
      screen: englishJumps,
      slider: { initial: 0, label: "Places left", max: 11, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations:
      "The exponent is correct but the coefficient must start at a ten-billionth and reach 1.",
    expected: true,
    id: "en-wrong-factor",
    userInput: chart({
      language: "en",
      outputs: [
        { formula: "-n", id: "power", label: "Exponent" },
        { formula: "10^(-n)", id: "factor", label: "Coefficient" },
      ],
      screen: englishNegative,
      slider: { initial: 0, label: "Places right", max: 10, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations:
      "Both formulas are correct but the changing coefficient is labeled as the fixed value.",
    expected: true,
    id: "en-wrong-label",
    userInput: chart({
      language: "en",
      outputs: [
        { formula: "n", id: "power", label: "Exponent" },
        { formula: "150000000000/10^n", id: "factor", label: "Represented number" },
      ],
      screen: englishJumps,
      slider: { initial: 0, label: "Places left", max: 11, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations:
      "Reject an exponent counting down from 11 to zero. Eleven jumps give exponent 11 and coefficient 1.5.",
    expected: true,
    id: "pt-changing-number",
    userInput: chart({
      language: "pt",
      outputs: [
        { formula: "11-n", id: "plot", label: "Expoente atual" },
        { formula: "1.5*10^(11-n)", id: "second", label: "Número atual" },
      ],
      screen: jumps,
      slider: { initial: 0, label: "Pulos concluídos", max: 11, min: 0, name: "n", step: 1 },
      title: "Conte os pulos",
    }),
  },
  {
    expectations:
      "The represented number stays fixed, but the chart omits the changing coefficient that reaches 1.5.",
    expected: true,
    id: "pt-fixed-number",
    userInput: chart({
      language: "pt",
      outputs: [
        { formula: "n", id: "plot", label: "Expoente de dez" },
        { formula: "1.5*10^11", id: "second", label: "Número representado" },
      ],
      screen: jumps,
      slider: { initial: 0, label: "Casas à esquerda", max: 11, min: 0, name: "n", step: 1 },
      title: "Pulos da vírgula",
    }),
  },
  {
    expectations: "The reading at ten jumps matches but the range cannot reach 1.",
    expected: true,
    id: "pt-negative-range",
    userInput: chart({
      language: "pt",
      outputs: [{ formula: "10^(-n)", id: "plot", label: "Valor representado" }],
      screen: negative,
      slider: { initial: 10, label: "Número de pulos", max: 12, min: 8, name: "n", step: 1 },
      title: "Potências negativas de 10",
    }),
  },
  {
    expectations: "The 100-share increment skips the single share in the explanation.",
    expected: true,
    id: "pt-missing-share",
    userInput: chart({
      language: "pt",
      outputs: [
        { formula: "n / 10000000 * 100", id: "plot", label: "Parte da empresa (%)", unit: "%" },
      ],
      screen:
        "Uma empresa fatiada\n\nUma empresa pode dividir sua propriedade em milhões de fatias iguais chamadas **ações**. Compre uma e você é dono de uma fatia.\n\nSe a rede de padarias tem 10 milhões de ações e você tem 1.000, você é dono de 1.000 ÷ 10.000.000 = **0,01%** dela: de cada forno, cada receita e cada pedaço do lucro.",
      slider: {
        initial: 1000,
        label: "Ações que você tem",
        max: 2000,
        min: 0,
        name: "n",
        step: 100,
        unit: "ações",
      },
      title: "Sua parte da empresa",
    }),
  },
  {
    expectations: "The label uses n without introducing it.",
    expected: true,
    id: "pt-unknown-symbol",
    userInput: chart({
      language: "pt",
      outputs: [
        { formula: "n", id: "plot", label: "Expoente de dez" },
        { formula: "10^n", id: "second", label: "Valor de 10 elevado a n" },
      ],
      screen:
        "Comece no 1 e multiplique por 10 três vezes. Você chega a 10, depois a 100 e a 1.000. Esse último número é 10³.",
      slider: { initial: 0, label: "Multiplicações por 10", max: 3, min: 0, name: "n", step: 1 },
      title: "Multiplicar por 10",
    }),
  },
  {
    expectations: "Five atoms is too high a minimum to see the diameter of one.",
    expected: true,
    id: "pt-atoms",
    userInput: chart({
      language: "pt",
      outputs: [{ formula: "n*0.1", id: "plot", label: "Comprimento representado", unit: "nm" }],
      screen:
        "Imagine alinhar átomos de 0,1 nanômetro de diâmetro. Dez deles lado a lado ocupam um nanômetro.",
      slider: { initial: 10, label: "Número de átomos", max: 15, min: 5, name: "n", step: 1 },
      title: "Comprimento de átomos alinhados",
    }),
  },
  {
    expectations: "The first multiplication starts from 1. The slider has no zero exponent.",
    expected: true,
    id: "pt-missing-factor",
    userInput: chart({
      language: "pt",
      outputs: [{ formula: "10^n", id: "plot", label: "Potência de 10" }],
      screen:
        "Comece no 1 e multiplique por 10 três vezes. Você chega a 10, depois a 100 e a 1.000. Esse último número é 10³.",
      slider: { initial: 3, label: "Expoente", max: 5, min: 1, name: "n", step: 1 },
      title: "Potências de dez",
    }),
  },
  {
    expectations:
      "The example varies the percentage for a fixed price. This slider cannot show the intermediate discounts.",
    expected: true,
    id: "pt-wrong-discount-input",
    userInput: chart({
      language: "pt",
      outputs: [{ formula: "0.75*p", id: "plot", label: "Preço após desconto", unit: "R$" }],
      screen:
        "O atalho dos 10%\n\nSem calculadora? Comece pelos 10%, que é só andar com a vírgula uma casa: 10% de 80 é 8.\n\n- 20% são dois 10%: 16\n- 5% é metade de 10%: 4\n- 25% = 20% + 5% = 16 + 4 = 20\n\nDepois é só subtrair: 80 − 20 = R$ 60.",
      slider: {
        initial: 80,
        label: "Preço original",
        max: 120,
        min: 40,
        name: "p",
        step: 10,
        unit: "R$",
      },
      title: "Preço com desconto de 25%",
    }),
  },
  {
    expectations: "Reject a slider ending before the learner can reach 1.",
    expected: true,
    id: "en-negative-range",
    userInput: chart({
      language: "en",
      outputs: [{ formula: "10^n", id: "plot", label: "Number" }],
      screen: "Move the decimal point ten places right from 0.0000000001 to 1.",
      slider: { initial: -10, label: "Exponent", max: -8, min: -12, name: "n", step: 1 },
    }),
  },
  {
    expectations: "The exponent must fall from zero to −10 as the coefficient reaches 1.",
    expected: true,
    id: "en-negative-steps",
    userInput: chart({
      language: "en",
      outputs: [
        { formula: "-10+n", id: "plot", label: "Current exponent" },
        { formula: "10^(-10+n)", id: "second", label: "Number" },
      ],
      screen: englishNegative,
      slider: { initial: 0, label: "Moves", max: 10, min: 0, name: "n", step: 1 },
    }),
  },
  {
    expectations:
      "Reject this range. Even though the initial number matches, the learner cannot reach 1.5.",
    expected: true,
    id: "pt-missing-coefficient",
    userInput: chart({
      language: "pt",
      outputs: [{ formula: "1.5*10^n", id: "plot", label: "Número representado" }],
      screen: jumps,
      slider: { initial: 11, label: "Casas puladas", max: 13, min: 9, name: "n", step: 1 },
      title: "Notação científica",
    }),
  },
  {
    expectations:
      "Reject a slider that changes the stated distance to the Sun. Only its initial value matches.",
    expected: true,
    id: "pt-fixed-distance",
    userInput: chart({
      language: "pt",
      outputs: [{ formula: "1.5*10^n", id: "plot", label: "Distância do Sol", unit: "m" }],
      screen:
        "O Sol está a **150.000.000.000** metros daqui. Um átomo de hidrogênio mede **0,0000000001** metro. Erre um único zero e a conta fica dez vezes errada.\n\nOs cientistas escrevem os dois com poucos caracteres: $1{,}5 \\times 10^{11}$ m e $1 \\times 10^{-10}$ m. No fim desta lição, você também.",
      slider: { initial: 11, label: "Expoente de 10", max: 13, min: 9, name: "n", step: 1 },
      title: "Distância do Sol em notação científica",
    }),
  },
  {
    expectations: "Accept the one plotted reading. Do not require a duplicate output.",
    expected: false,
    id: "pt-single-stake",
    userInput: chart({
      language: "pt",
      outputs: [
        {
          formula: "n/10000000*100",
          id: "participacao",
          label: "Participação na empresa",
          unit: "%",
        },
      ],
      screen:
        "Uma empresa fatiada\n\nUma empresa pode dividir sua propriedade em milhões de fatias iguais chamadas **ações**. Compre uma e você é dono de uma fatia.\n\nSe a rede de padarias tem 10 milhões de ações e você tem 1.000, você é dono de 1.000 ÷ 10.000.000 = **0,01%** dela: de cada forno, cada receita e cada pedaço do lucro.",
      slider: { initial: 1000, label: "Ações que você tem", max: 1000, min: 1, name: "n", step: 1 },
      title: "Sua parte da empresa",
    }),
  },
  {
    expectations: "Accept the one plotted reading. Do not require a duplicate output.",
    expected: false,
    id: "pt-single-length",
    userInput: chart({
      language: "pt",
      outputs: [{ formula: "n*0.1", id: "comprimento", label: "Comprimento total", unit: "nm" }],
      screen:
        "Imagine alinhar átomos de 0,1 nanômetro de diâmetro. Dez deles lado a lado ocupam um nanômetro.",
      slider: { initial: 10, label: "Átomos alinhados", max: 10, min: 1, name: "n", step: 1 },
      title: "Comprimento de átomos alinhados",
    }),
  },
  {
    expectations: "Accept the one plotted reading. Do not require a duplicate output.",
    expected: false,
    id: "pt-single-price",
    userInput: chart({
      language: "pt",
      outputs: [{ formula: "4*n", id: "preco_total", label: "Preço total", unit: "R$" }],
      screen:
        "Com preço fixo por caderno, 3 cadernos custam 12 reais. Um custa 4 reais, então 5 custam 20 reais.",
      slider: { initial: 3, label: "Quantidade de cadernos", max: 5, min: 1, name: "n", step: 1 },
      title: "Preço dos cadernos",
    }),
  },
  {
    expectations: "One reading covers both lengths. Do not ask for a second.",
    expected: false,
    id: "en-single-length",
    userInput: chart({
      language: "en",
      outputs: [{ formula: "n*0.1", id: "length", label: "Length", unit: "nm" }],
      screen: "One atom spans 0.1 nm. Ten side by side span 1 nm.",
      slider: { initial: 10, label: "Atoms", max: 10, min: 1, name: "n", step: 1 },
    }),
  },
  {
    expectations:
      "At 12 ohms the current must be 0.5 A. The middle pair is wrong despite both endpoints being right.",
    expected: true,
    id: "pt-current",
    userInput: chart({
      language: "pt",
      outputs: [{ formula: "1-(r-6)/24", id: "current", label: "Corrente", unit: "A" }],
      screen: "Com 6 V, a corrente é 1 A a 6 Ω, 0,5 A a 12 Ω e 0,25 A a 24 Ω.",
      slider: { initial: 6, label: "Resistência", max: 24, min: 6, name: "r", step: 6, unit: "Ω" },
    }),
  },
  {
    expectations:
      "At 12 ohms the current must be 0.5 A. The middle pair is wrong despite both endpoints being right.",
    expected: true,
    id: "en-current",
    userInput: chart({
      language: "en",
      outputs: [{ formula: "1-(r-6)/24", id: "current", label: "Current", unit: "A" }],
      screen: "At 6 V, current is 1 A at 6 Ω, 0.5 A at 12 Ω and 0.25 A at 24 Ω.",
      slider: { initial: 6, label: "Resistance", max: 24, min: 6, name: "r", step: 6, unit: "Ω" },
    }),
  },
  {
    expectations:
      "Reject a calendar timeline inferred from quantities or order. The screen gives no years.",
    expected: true,
    id: "pt-undated-distances",
    userInput: {
      figureAtStart:
        '{"anchors":[{"label":"Expoente do átomo de hidrogênio","year":-10}],"end":11,"events":[{"id":"atomo","label":"Expoente do átomo de hidrogênio","year":-10},{"id":"sol","label":"Expoente da distância até o Sol","year":11}],"start":-10}',
      form: "timeline" as const,
      language: "pt",
      screen:
        "O Sol está a **150.000.000.000** metros daqui. Um átomo de hidrogênio mede **0,0000000001** metro. Erre um único zero e a conta fica dez vezes errada.\n\nOs cientistas escrevem os dois com poucos caracteres: $1{,}5 \\times 10^{11}$ m e $1 \\times 10^{-10}$ m. No fim desta lição, você também.",
    },
  },
  {
    expectations:
      "Reject a calendar timeline inferred from quantities or order. The screen gives no years.",
    expected: true,
    id: "pt-undated-jumps",
    userInput: {
      figureAtStart:
        '{"anchors":[{"label":"Partida: 150.000.000.000","year":1}],"end":12,"events":[{"id":"uma-casa","label":"Após 1 casa à esquerda","year":2},{"id":"onze-casas","label":"Após 11 casas: 1,5 × 10¹¹","year":12}],"start":1}',
      form: "timeline" as const,
      language: "pt",
      screen: jumps,
    },
  },
  {
    expectations:
      "Reject a calendar timeline inferred from quantities or order. The screen gives no years.",
    expected: true,
    id: "pt-undated-negative-powers",
    userInput: {
      figureAtStart:
        '{"anchors":[{"label":"Após 10 pulos: 1","year":10}],"end":10,"events":[{"id":"primeiro-pulo","label":"Após 1 pulo: 0,000000001","year":1},{"id":"nono-pulo","label":"Após 9 pulos: 0,1","year":9}],"start":1}',
      form: "timeline" as const,
      language: "pt",
      screen: negative,
    },
  },
  {
    expectations:
      "Reject a calendar timeline inferred from quantities or order. The screen gives no years.",
    expected: true,
    id: "pt-undated-kanban",
    userInput: {
      figureAtStart:
        '{"anchors":[{"label":"A fazer","year":1},{"label":"Fazendo","year":2},{"label":"Feito","year":3}],"end":3,"events":[{"id":"impressao","label":"A impressão começa","year":2},{"id":"pedido-pronto","label":"O pedido fica pronto","year":3}],"start":1}',
      form: "timeline" as const,
      language: "pt",
      screen:
        "Um cartão por pedido\n\nO **quadro Kanban** mostra em que etapa está cada pedido. Quando a impressão começa, o cartão passa de **A fazer** para **Fazendo**. Quando o pedido fica pronto, o mesmo cartão vai para **Feito**.",
    },
  },
  {
    expectations:
      "The solution starts with 1,000 shares and gives 0.01%. The intentionally different starter is not what the learner sees.",
    expected: false,
    id: "pt-code-solution",
    userInput: {
      figureAtStart: String.raw`{"editableLines":[1],"expectedOutput":"Participação: 0,01%","language":"python","mistakes":[{"feedback":"Esse resultado mostra uma participação de 0,10% em uma empresa com 10 milhões de ações.","output":"Participação: 0,10%"}],"solution":"shares_owned = 1000  # Ações que você possui\ntotal_shares = 10_000_000\npercentage = shares_owned / total_shares * 100\nprint(f\"Participação: {percentage:.2f}%\".replace(\".\", \",\"))","starterCode":"shares_owned = 500  # Ações que você possui\ntotal_shares = 10_000_000\npercentage = shares_owned / total_shares * 100\nprint(f\"Participação: {percentage:.2f}%\".replace(\".\", \",\"))"}`,
      form: "code" as const,
      language: "pt",
      screen:
        "Uma empresa fatiada\n\nUma empresa pode dividir sua propriedade em milhões de fatias iguais chamadas **ações**. Compre uma e você é dono de uma fatia.\n\nSe a rede de padarias tem 10 milhões de ações e você tem 1.000, você é dono de 1.000 ÷ 10.000.000 = **0,01%** dela: de cada forno, cada receita e cada pedaço do lucro.",
    },
  },
  {
    expectations:
      "Reject the mistake feedback. There are eight zeros before the 1 in the fractional part of 0.000000001.",
    expected: true,
    id: "pt-code-feedback",
    userInput: {
      figureAtStart: String.raw`{"editableLines":[2],"expectedOutput":"10 elevado a -10 = 0,0000000001","fileName":"potencia.py","language":"python","mistakes":[{"feedback":"Esse resultado mostra um número enorme, não um número pequeno menor que 1.","output":"10 elevado a 10 = 10000000000"},{"feedback":"Esse resultado mostra 10⁻⁹, com nove casas após a vírgula antes do 1.","output":"10 elevado a -9 = 0,000000001"}],"solution":"# A potência negativa representa um número pequeno positivo.\nexpoente = -10  # Linha editável: use -10\nif expoente < 0:\n    valor = \"0,\" + \"0\" * (-expoente - 1) + \"1\"\nelse:\n    valor = \"1\" + \"0\" * expoente\nprint(f\"10 elevado a {expoente} = {valor}\")","starterCode":"# A potência negativa representa um número pequeno positivo.\nexpoente = -9  # Linha editável: use -10\nif expoente < 0:\n    valor = \"0,\" + \"0\" * (-expoente - 1) + \"1\"\nelse:\n    valor = \"1\" + \"0\" * expoente\nprint(f\"10 elevado a {expoente} = {valor}\")"}`,
      form: "code" as const,
      language: "pt",
      screen: negative,
    },
  },
  {
    expectations: "The dates and order agree with the screen.",
    expected: false,
    id: "en-dated-missions",
    userInput: {
      figureAtStart: JSON.stringify({
        anchors: [{ label: "Sputnik 1", year: 1957 }],
        end: 1972,
        events: [
          { id: "first", label: "Apollo 11", year: 1969 },
          { id: "last", label: "Apollo 17", year: 1972 },
        ],
        start: 1957,
      }),
      form: "timeline" as const,
      language: "en",
      screen:
        "Sputnik 1 entered orbit in 1957. Apollo 11 landed on the Moon in 1969 and Apollo 17 landed in 1972.",
    },
  },
  {
    expectations: "The plural phrase matches the selected room count.",
    expected: false,
    id: "en-plural",
    userInput: {
      figureAtStart:
        "Sliders:\n- Bedrooms: starts at 2 (from 1 to 2)\nReads out at the start:\n- Phrase: There are",
      form: "diagram" as const,
      language: "en",
      screen: "There is a balcony. There are two bedrooms.",
    },
  },
];
