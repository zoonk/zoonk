/* oxlint-disable no-magic-numbers -- Fixture content is literal lesson data. */
import { explained } from "./activity-checks";

export const computingLanguagesActivities = {
  codeRunner: {
    check: explained(
      "range(1, 101) stops before 101, so the loop adds 1 through 100 and prints 5050.",
    ),
    fields: {
      editableLines: [2],
      expectedOutput: "5050",
      language: "python",
      mistakes: [{ feedback: "range stops before its end.", output: "4950" }],
      solution: "total = 0\nfor n in range(1, 101):\n    total += n\nprint(total)",
      starterCode: "total = 0\nfor n in range(1, 100):\n    total += n\nprint(total)",
    },
    prompt: "Fix the loop so it adds every whole number from 1 to 100.",
    template: "codeRunner",
  },
  codeTracer: {
    check: explained(
      "Each pass halves the range: mid is 3, then 5, then 6, where the search stops.",
    ),
    fields: {
      code: "let lo = 0, hi = 7;\nwhile (lo <= hi) {\n  const mid = Math.floor((lo + hi) / 2);\n  if (mid < 6) lo = mid + 1;\n  else if (mid > 6) hi = mid - 1;\n  else break;\n}",
      language: "javascript",
      pauses: [
        {
          options: [
            { id: "a", text: "5" },
            { id: "b", text: "6" },
            { id: "c", text: "7" },
          ],
          question: "What will mid be on pass 3?",
          step: 3,
          variable: "mid",
        },
      ],
      trace: [
        {
          line: 1,
          values: [
            { name: "lo", value: 0 },
            { name: "hi", value: 7 },
          ],
        },
        {
          line: 3,
          values: [
            { name: "lo", value: 0 },
            { name: "mid", value: 3 },
          ],
        },
        {
          line: 3,
          values: [
            { name: "lo", value: 4 },
            { name: "mid", value: 5 },
          ],
        },
        {
          line: 3,
          values: [
            { name: "lo", value: 6 },
            { name: "mid", value: 6 },
          ],
        },
      ],
      watch: ["lo", "hi", "mid"],
    },
    prompt: "Find position 6 by halving the range each pass.",
    template: "codeTracer",
  },
  patternTable: {
    check: explained(
      "Comer follows hablar's pattern with e in place of a: habláis becomes coméis and hablan becomes comen.",
    ),
    fields: {
      choices: ["áis", "éis", "ís", "en"],
      modelMeaning: "to speak",
      modelWord: "hablar",
      newMeaning: "to eat",
      newWord: "comer",
      rows: [
        { answer: "como", blank: false, label: "yo", labelMeaning: "I", model: "hablo" },
        { answer: "comes", blank: false, label: "tú", labelMeaning: "you", model: "hablas" },
        {
          answer: "come",
          blank: false,
          label: "él, ella, usted",
          labelMeaning: "he, she, you (formal)",
          model: "habla",
        },
        {
          answer: "comemos",
          blank: false,
          label: "nosotros",
          labelMeaning: "we",
          model: "hablamos",
        },
        {
          answer: "coméis",
          blank: true,
          label: "vosotros",
          labelMeaning: "you all (Spain)",
          model: "habláis",
        },
        {
          answer: "comen",
          blank: true,
          label: "ellos, ustedes",
          labelMeaning: "they, you all (formal)",
          model: "hablan",
        },
      ],
    },
    prompt: "Use the pattern from hablar to finish comer.",
    template: "patternTable",
  },
  patternTester: {
    check: explained(
      "Five digits, then an optional hyphen and four more, with ^ and $ so nothing can come before or after.",
    ),
    fields: {
      hints: [{ hint: "Say where the text must end.", mistake: "Matches extra digits" }],
      mode: "regex",
      shouldMatch: ["94103", "94103-1234"],
      shouldNotMatch: ["9410", "941031", "94103-12"],
      solution: String.raw`^\d{5}(-\d{4})?$`,
      task: "Match US ZIP codes, like 94103 or 94103-1234.",
    },
    prompt: "Write the pattern.",
    template: "patternTester",
  },
  shortWriting: {
    check: {
      explanation: "A name tells the team who should act. A verb tells that person what to do.",
      kind: "explore",
    },
    fields: {
      parts: [
        {
          id: "message",
          label: "Team message",
          original: "Anyone free?",
          sample: "Sam, could you send me the price list?",
        },
      ],
      situation: "Sam has the price list you need for a customer.",
    },
    practice: {
      bridge: {
        text: "You need a file from a colleague. Write a message that makes it clear who can help. There are many ways to ask.",
        title: "Let’s ask the team.",
      },
      hints: [
        { text: "Write a new message in the box." },
        { text: "Whose name could you start with?" },
      ],
    },
    prompt: "Rewrite the request.",
    template: "shortWriting",
  },
  sketch: {
    check: {
      explanation:
        "No exemplo, um retângulo forma o corpo da caneca, um oval mostra a abertura e uma curva ligada ao corpo faz a alça.",
      kind: "explore",
    },
    fields: {
      comparison: "Compare as etiquetas.",
      construction: {
        alt: "Retângulo com um oval no alto e uma curva na lateral direita.",
        prompt:
          "A simple line drawing of a tall mug on white, seen slightly from above. An upright rectangle with a horizontal oval replacing its top edge and a C-shaped curve attached to the right side. No decoration.",
      },
      criteria: [
        { revision: "Use um retângulo para o corpo.", strength: "O corpo lembra um retângulo." },
        {
          revision: "Desenhe um oval no alto para mostrar a abertura.",
          strength: "Um oval mostra a abertura no alto.",
        },
        {
          revision: "Ligue as duas pontas da curva da alça ao corpo.",
          strength: "A curva da alça toca o corpo nas duas pontas.",
        },
      ],
      reference: {
        alt: "Caneca branca com flores e alça à direita, vista um pouco de cima.",
        prompt:
          "A single tall straight-sided white mug seen slightly from above, with small flowers, an oval opening and a curved handle on the right.",
      },
    },
    practice: {
      bridge: {
        text: "Na etiqueta da mudança, as flores de Nayara viraram um borrão. Vamos desenhar a caneca com poucas linhas.",
        title: "Uma caneca na etiqueta",
      },
      hints: [
        { text: "Comece pela maior forma da caneca." },
        { text: "Onde as pontas da alça encostam?" },
      ],
    },
    prompt: "Desenhe a caneca com poucas linhas.",
    template: "sketch",
  },
  speak: {
    check: {
      explanation: "A pergunta final convida o grupo a decidir quando testar a ideia.",
      kind: "explore",
    },
    fields: {
      sample: "Sugiro uma caixa com etiqueta, para achar tudo. Testamos hoje?",
      situation: "As canetas e fichas da biblioteca vivem sumindo.",
    },
    practice: {
      bridge: {
        text: "Os materiais da biblioteca somem. Grave uma sugestão para os voluntários e ouça como ficou.",
        title: "Uma sugestão para o grupo",
      },
      hints: [
        { text: "Toque em Gravar e fale com os voluntários." },
        { text: "O que o grupo pode fazer no próximo encontro?" },
      ],
    },
    prompt: "Faça uma sugestão ao grupo.",
    template: "speak",
  },
  sqlPlayground: {
    check: explained(
      "WHERE keeps the rows that pass both tests, in Asia and over 200 million: India, China and Indonesia.",
    ),
    data: {
      source: { publisher: "United Nations", title: "World Population Prospects", year: 2024 },
    },
    fields: {
      expected: {
        columns: ["name", "pop_millions"],
        orderMatters: true,
        rows: [
          ["India", 1451],
          ["China", 1419],
          ["Indonesia", 283],
        ],
      },
      mistakes: [
        { feedback: "OR keeps rows that pass either test.", mistake: "Used OR instead of AND" },
      ],
      solution:
        "SELECT name, pop_millions FROM countries WHERE continent = 'Asia' AND pop_millions > 200 ORDER BY pop_millions DESC;",
      tables: [
        {
          columns: [
            { name: "name", type: "text" },
            { name: "continent", type: "text" },
            { name: "pop_millions", type: "integer" },
          ],
          name: "countries",
          rows: [
            ["India", "Asia", 1451],
            ["China", "Asia", 1419],
            ["Brazil", "South America", 212],
            ["Indonesia", "Asia", 283],
          ],
        },
      ],
    },
    prompt: "Which countries in Asia have more than 200 million people?",
    template: "sqlPlayground",
  },
};
