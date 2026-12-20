export const TEST_CASES = [
  {
    expectations:
      "Accept the mathematical rule. Moving the exponent changes the number represented, starting at the screen's example.",
    expected: false,
    id: "pt-changing-number",
    userInput: {
      figureAtStart:
        "Title: Notação científica\nSliders:\n- Casas puladas: starts at 11 (from 9 to 13)\nReads out at the start:\n- Número representado: 150.000.000.000\nPlot: Número representado = 1.5*10^n across n (Casas puladas)",
      form: "chart" as const,
      language: "pt",
      screen:
        "Conte os pulos\n\nA notação científica escreve um número como **um número de 1 a 10, vezes uma potência de dez**: $a \\times 10^n$.\n\nA potência $n$ conta quantas casas a vírgula pula. Parta de 150.000.000.000 e ande com a vírgula 11 casas para a esquerda: você chega a 1,5. Então fica $1{,}5 \\times 10^{11}$.",
    },
  },
  {
    expectations:
      "Reject a slider that changes the stated distance to the Sun. Only its initial value matches.",
    expected: true,
    id: "pt-fixed-distance",
    userInput: {
      figureAtStart:
        "Title: Distância do Sol em notação científica\nSliders:\n- Expoente de 10: starts at 11 (from 9 to 13)\nReads out at the start:\n- Distância do Sol: 150.000.000.000\u00A0m\nPlot: Distância do Sol = 1.5*10^n across n (Expoente de 10)",
      form: "chart" as const,
      language: "pt",
      screen:
        "O Sol está a **150.000.000.000** metros daqui. Um átomo de hidrogênio mede **0,0000000001** metro. Erre um único zero e a conta fica dez vezes errada.\n\nOs cientistas escrevem os dois com poucos caracteres: $1{,}5 \\times 10^{11}$ m e $1 \\times 10^{-10}$ m. No fim desta lição, você também.",
    },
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
      screen:
        "Conte os pulos\n\nA notação científica escreve um número como **um número de 1 a 10, vezes uma potência de dez**: $a \\times 10^n$.\n\nA potência $n$ conta quantas casas a vírgula pula. Parta de 150.000.000.000 e ande com a vírgula 11 casas para a esquerda: você chega a 1,5. Então fica $1{,}5 \\times 10^{11}$.",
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
      screen:
        "Números pequenos, potências negativas\n\nPara números menores que 1, a vírgula pula para a direita e a potência fica negativa. De 0,0000000001 até chegar a 1 são 10 pulos, então fica $1 \\times 10^{-10}$.\n\nPotência negativa não faz um número negativo. Ela quer dizer *pequeno*: $10^{-10}$ é um décimo de bilionésimo.",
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
      screen:
        "Números pequenos, potências negativas\n\nPara números menores que 1, a vírgula pula para a direita e a potência fica negativa. De 0,0000000001 até chegar a 1 são 10 pulos, então fica $1 \\times 10^{-10}$.\n\nPotência negativa não faz um número negativo. Ela quer dizer *pequeno*: $10^{-10}$ é um décimo de bilionésimo.",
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
