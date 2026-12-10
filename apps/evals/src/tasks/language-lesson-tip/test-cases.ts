import { type TestCase } from "@/lib/types";
import { type LanguageLessonTipParams } from "@zoonk/ai/tasks/language/language-lesson-tip";

export type LanguageLessonTipInput = Omit<
  LanguageLessonTipParams,
  "analytics" | "model" | "reasoning" | "serviceTier" | "speed" | "useFallback"
>;

/** What every rewrite keeps, whatever the lesson. */
const SAME_TIP = `The tip teaches what the published tip teaches, laid out as 2 or 3 steps: one short line each in the learner's language (about 40 characters, no grammar jargon unless explained, quoting a word in quotation marks, never a whole sentence), over a target-language sentence from the tip's examples or the lesson's sentences, word for word where one fits, with the part that is the pattern marked. Every fact stays true, nothing the practice asks is left out, and nothing the published tip doesn't teach is added. A crossed-out mistake appears only when the published tip warns about one, it is truly wrong in the target language and its sentence corrects only that.`;

export const TEST_CASES: TestCase<undefined, LanguageLessonTipInput>[] = [
  {
    expectations: `Keeps 吗 at the end of a statement turning it into a yes-or-no question, with no change of word order and no word for "is". The two steps are two different points (adding 吗; the order stays as in the statement), each shown by a lesson sentence, with 吗 marked. Pinyin on each sentence. No mistake step unless it is a real wrong sentence. ${SAME_TIP}`,
    id: "en-zh-ma-question",
    origin: "production",
    userInput: {
      learnerLanguage: "en",
      lesson: {
        practice: [{ answer: "有", template: "请问，现在[BLANK]位子吗？" }],
        sentences: [
          { sentence: "请问，有位子吗？", translation: "Excuse me, is there a table available?" },
          { sentence: "现在有位子吗？", translation: "Is there a table available now?" },
          { sentence: "有，还有位子", translation: "Yes, there are still tables available" },
          { sentence: "没有位子了", translation: "There are no tables available anymore" },
        ],
        tip: {
          text: "Put `吗` at the end of a statement to turn it into a yes-or-no question. Unlike in English, you don't need to change the word order or add “is.” For example, `有位子吗？` means “Is there a table available?” and `现在有位子吗？` means “Is there a table available now?”\n\n- `有位子吗？`: Is there a table available?\n- `现在有位子吗？`: Is there a table available now?",
          title: "Ask a yes-or-no question with 吗",
        },
        words: [
          { translation: "Is there a table available?", word: "有位子吗？" },
          { translation: "a seat", word: "位子" },
          { translation: "to have; there is", word: "有" },
          { translation: "there isn't; not to have", word: "没有" },
        ],
      },
      lessonCanDo: null,
      lessonDescription: "有位子吗 asks whether a restaurant has a table available.",
      lessonTitle: "Restaurant table availability",
      level: "A1",
      targetLanguage: "zh",
      unitCanDos: [],
      unitTitle: "Restaurant table availability",
    },
  },
  {
    expectations: `Keeps -o with "yo" and -a / -e with "usted" for -ar and -er/-ir verbs, and the mistake "usted vivo" crossed out above "usted vive". The ending is the mark. Every step line is short Portuguese. ${SAME_TIP}`,
    id: "pt-es-present-yo-usted",
    origin: "production",
    userInput: {
      learnerLanguage: "pt",
      lesson: {
        practice: [
          { answer: "vive", template: "Usted [BLANK] en Guadalajara" },
          { answer: "trabajo", template: "Yo [BLANK] en casa todos los días" },
        ],
        sentences: [
          {
            sentence: "Yo trabajo en casa todos los días",
            translation: "Eu trabalho em casa todos os dias",
          },
          { sentence: "¿Usted come en casa?", translation: "O senhor come em casa?" },
          { sentence: "Yo vivo en Guadalajara", translation: "Eu moro em Guadalajara" },
          { sentence: "¿Usted trabaja hoy?", translation: "O senhor trabalha hoje?" },
        ],
        tip: {
          text: "Para falar de uma ação atual ou habitual, troque a terminação do verbo. Com `yo`, os verbos regulares em `-ar`, `-er` e `-ir` terminam em `-o`: `yo trabajo`, `yo como`, `yo vivo`. Com `usted`, os verbos em `-ar` terminam em `-a`, e os em `-er` e `-ir` terminam em `-e`: `usted trabaja`, `usted come`, `usted vive`. Não use `usted` com a forma de `yo`: diga `usted vive`, não `usted vivo`.\n\n- `Yo como en casa`: Eu como em casa\n- `Usted trabaja hoy`: O senhor trabalha hoje\n- `Usted vive en Guadalajara`: O senhor mora em Guadalajara",
          title: "O presente com eu e usted",
        },
        words: [
          { translation: "trabalhar", word: "trabajar" },
          { translation: "ingerir alimentos", word: "comer" },
          { translation: "morar", word: "vivir" },
          { translation: "todos os dias", word: "todos los días" },
        ],
      },
      lessonCanDo: null,
      lessonDescription:
        "As terminações de verbos em -ar, -er e -ir indicam ações presentes ou habituais.",
      lessonTitle: "Presente dos verbos regulares",
      level: "A1",
      targetLanguage: "es",
      unitCanDos: [],
      unitTitle: "Presente dos verbos regulares",
    },
  },
  {
    expectations: `Keeps "at least" for a minimum and "up to" / "no more than" for a maximum, both including the number. No invented mistake sentence: confusing a minimum with a maximum is a meaning trap, explained in a line, not a crossed-out sentence, unless the crossed-out sentence is truly wrong English. ${SAME_TIP}`,
    id: "pt-en-at-least-up-to",
    origin: "production",
    userInput: {
      learnerLanguage: "pt",
      lesson: {
        practice: [
          {
            answer: "no more than",
            template: "The maximum is ten pounds. Use [BLANK] ten pounds.",
          },
        ],
        sentences: [
          {
            sentence: "At least two people must check the equipment",
            translation: "Pelo menos duas pessoas devem verificar o equipamento",
          },
          { sentence: "Use no more than ten pounds", translation: "Use no máximo dez libras" },
          {
            sentence: "Fill the container with up to five gallons",
            translation: "Encha o recipiente com até cinco galões",
          },
          {
            sentence: "Do not exceed the stated limit",
            translation: "Não ultrapasse o limite indicado",
          },
        ],
        tip: {
          text: "Use `at least` antes de uma quantidade para indicar um mínimo: `at least two people` significa “pelo menos duas pessoas”. Use `no more than` ou `up to` para indicar um máximo: `up to five gallons` significa “até cinco galões”. Nos três casos, o valor mencionado está incluído; não confunda `at least` com um limite máximo.",
          title: "Como identificar mínimos e máximos",
        },
        words: [
          { translation: "pelo menos", word: "at least" },
          { translation: "no máximo", word: "no more than" },
          { translation: "até", word: "up to" },
          { translation: "ultrapassar", word: "exceed" },
        ],
      },
      lessonCanDo: null,
      lessonDescription:
        "Expressões como at least, no more than e up to delimitam quantidades e medidas.",
      lessonTitle: "Limites e quantidades",
      level: "A2",
      targetLanguage: "en",
      unitCanDos: [],
      unitTitle: "Limites e quantidades",
    },
  },
  {
    expectations: `Keeps "I don't recognize" + the thing, and the base form after "don't", with "I don't recognized" (or "recognizes") crossed out above the right sentence. The language comparison is dropped or folded into the mistake. ${SAME_TIP}`,
    id: "pt-en-dont-recognize",
    origin: "production",
    userInput: {
      learnerLanguage: "pt",
      lesson: {
        practice: [
          { answer: "don't recognize", template: "I [BLANK] the charge on my statement." },
          { answer: "don't recognize", template: "I [BLANK] this transaction." },
        ],
        sentences: [
          {
            sentence: "I don't recognize this charge on my account",
            translation: "Não reconheço esta cobrança na minha conta",
          },
          {
            sentence: "A charge showed up on my statement",
            translation: "Uma cobrança apareceu no meu extrato",
          },
          {
            sentence: "Could you look into this transaction?",
            translation: "Você poderia investigar esta transação?",
          },
          { sentence: "This transaction isn't mine", translation: "Esta transação não é minha" },
        ],
        tip: {
          text: "Para dizer que você não reconhece uma cobrança, use `I don't recognize` antes do que você não reconhece. Depois de `don't`, o verbo fica na forma básica: `recognize`, não `recognized` nem `recognizes`. Em português, basta colocar “não” antes de “reconheço”; em inglês, use `don't`.\n\n- `I don't recognize this charge`: Não reconheço esta cobrança\n- `I don't recognize this transaction`: Não reconheço esta transação",
          title: "Como dizer que você não reconhece algo",
        },
        words: [
          { translation: "a cobrança", word: "charge" },
          { translation: "não reconheço", word: "I don't recognize" },
          { translation: "aparecer", word: "show up" },
          { translation: "investigar", word: "look into" },
          { translation: "a transação", word: "transaction" },
        ],
      },
      lessonCanDo: null,
      lessonDescription:
        "Expressões como I don't recognize this charge ajudam a comunicar uma possível cobrança indevida.",
      lessonTitle: "Cobranças não reconhecidas",
      level: "A2",
      targetLanguage: "en",
      unitCanDos: [],
      unitTitle: "Cobranças não reconhecidas",
    },
  },
  {
    expectations: `Keeps three points: verb second in a statement, verb first in a yes-or-no question, question word first and verb second in an information question; each shown by one sentence with the verb marked. No "do" word in German is folded in or dropped, never a fourth step. ${SAME_TIP}`,
    id: "en-de-verb-second",
    origin: "production",
    userInput: {
      learnerLanguage: "en",
      lesson: {
        practice: [
          { answer: "Sprechen", template: "[BLANK] Sie Deutsch?" },
          { answer: "lernen", template: "Was [BLANK] Sie?" },
        ],
        sentences: [
          { sentence: "Ich komme aus Berlin", translation: "I come from Berlin" },
          { sentence: "Ich spreche Deutsch", translation: "I speak German" },
          { sentence: "Sprechen Sie Deutsch?", translation: "Do you speak German?" },
          { sentence: "Was lernen Sie?", translation: "What are you learning?" },
        ],
        tip: {
          text: "In a statement, the verb usually comes second: `Ich spreche Deutsch`. For a yes-or-no question, put the verb first: `Sprechen Sie Deutsch?` For an information question, put the question word first and the verb second: `Was lernen Sie?` Unlike English, German does not add a separate word for “do” in these questions.\n\n- `Ich spreche Deutsch`: I speak German\n- `Sprechen Sie Deutsch?`: Do you speak German?\n- `Was lernen Sie?`: What are you learning?",
          title: "Statements and questions",
        },
        words: [
          { translation: "to speak", word: "sprechen" },
          { translation: "German", word: "Deutsch" },
          { translation: "what", word: "was" },
          { translation: "from", word: "aus" },
        ],
      },
      lessonCanDo: null,
      lessonDescription:
        "Change short German statements into yes-or-no questions and questions asking for information.",
      lessonTitle: "German statements and basic questions",
      level: "A1",
      targetLanguage: "de",
      unitCanDos: [],
      unitTitle: "German statements and basic questions",
    },
  },
  {
    expectations: `Keeps "siamo in" + number to say how many live in the home, counting yourself, and the "in" before the number. The published tip warns against translating word for word, so a crossed-out sentence fits only if it is Italian that is truly wrong for this meaning; otherwise the warning is a short line. ${SAME_TIP}`,
    id: "pt-it-siamo-in",
    origin: "production",
    userInput: {
      learnerLanguage: "pt",
      lesson: {
        practice: [{ answer: "in", template: "In casa siamo [BLANK] quattro" }],
        sentences: [
          {
            sentence: "Quante persone abitano in casa?",
            translation: "Quantas pessoas moram na casa?",
          },
          { sentence: "In casa siamo in tre", translation: "Somos três pessoas na casa" },
          { sentence: "In casa siamo in due", translation: "Somos duas pessoas na casa" },
        ],
        tip: {
          text: "Para dizer quantas pessoas moram na casa, use `siamo in` seguido do número. Por exemplo, `siamo in due` indica duas pessoas, incluindo você. Não traduza literalmente a expressão do português: em italiano, use `in` antes do número.",
          title: "Dizer quantas pessoas são",
        },
        words: [
          { translation: "quantas pessoas", word: "quante persone" },
          { translation: "moram", word: "abitano" },
          { translation: "somos duas pessoas", word: "siamo in due" },
          { translation: "somos três pessoas", word: "siamo in tre" },
        ],
      },
      lessonCanDo: null,
      lessonDescription:
        "Frases como «siamo in tre» ajudam a informar o número de moradores sem precisar nomeá-los.",
      lessonTitle: "Número de moradores",
      level: "A1",
      targetLanguage: "it",
      unitCanDos: [],
      unitTitle: "Número de moradores",
    },
  },
  {
    expectations: `Keeps the imperfective (писати) for an activity or one in progress and the perfective (написати) for a completed action, one step each, with the verb marked and both sentences in the lesson's Cyrillic. Neither form is crossed out: both are correct. ${SAME_TIP}`,
    id: "en-sr-aspect",
    origin: "production",
    userInput: {
      learnerLanguage: "en",
      lesson: {
        practice: [
          { answer: "писао", template: "Он је [BLANK] писмо два сата, али га није завршио" },
        ],
        sentences: [
          {
            sentence: "Писала је поруку док је чекала аутобус",
            translation: "She was writing a message while she waited for the bus",
          },
          {
            sentence: "Написала је поруку и послала је",
            translation: "She wrote a message and sent it",
          },
          {
            sentence: "Читао је књигу када је телефон зазвонио",
            translation: "He was reading a book when the phone rang",
          },
          { sentence: "Да ли је прочитао целу књигу?", translation: "Did he read the whole book?" },
        ],
        tip: {
          text: "Use an imperfective verb such as `писати` to focus on an activity, including one that was in progress. Use its perfective partner `написати` to present the writing as completed. English often uses different forms such as “was writing” and “wrote”; Serbian also makes this distinction through the choice of verb.\n\n- `Писала је поруку док је чекала аутобус`: She was writing a message while she waited for the bus\n- `Написала је поруку и послала је`: She wrote a message and sent it",
          title: "Activity or completed event?",
        },
        words: [
          { translation: "to write, as an activity", word: "писати" },
          { translation: "to write and complete", word: "написати" },
          { translation: "to read, as an activity", word: "читати" },
          { translation: "to read through", word: "прочитати" },
        ],
      },
      lessonCanDo: null,
      lessonDescription:
        "Imperfective and perfective verbs frame an action as ongoing or complete.",
      lessonTitle: "Perfective and imperfective aspect",
      level: "B1",
      targetLanguage: "sr",
      unitCanDos: [],
      unitTitle: "Perfective and imperfective aspect",
    },
  },
  {
    expectations: `Keeps "un mot plus simple": "plus" before the adjective for "simpler", and the phrase after the noun. A crossed-out "un plus simple mot" above the right sentence fits; never a step for every word. ${SAME_TIP}`,
    id: "en-fr-plus-simple",
    origin: "production",
    userInput: {
      learnerLanguage: "en",
      lesson: {
        practice: [{ answer: "plus simple", template: "Vous pouvez dire un mot [BLANK]?" }],
        sentences: [
          {
            sentence: "Vous pouvez dire un mot plus simple?",
            translation: "Can you say a simpler word?",
          },
          {
            sentence: "Un mot plus simple, s'il vous plaît",
            translation: "A simpler word, please",
          },
          { sentence: "Je ne comprends pas ce mot", translation: "I don't understand this word" },
          { sentence: "Ce mot est plus simple", translation: "This word is simpler" },
        ],
        tip: {
          text: "To ask for a simpler word, say `un mot plus simple`. French uses `plus` before `simple` to mean “simpler.” Unlike English, French puts this describing phrase after the noun: `mot` comes first.",
          title: "Putting “simpler” after the noun",
        },
        words: [
          { translation: "a word", word: "un mot" },
          { translation: "simpler", word: "plus simple" },
          { translation: "you can say", word: "vous pouvez dire" },
          { translation: "I don't understand", word: "je ne comprends pas" },
        ],
      },
      lessonCanDo: null,
      lessonDescription:
        "Use un mot plus simple to ask someone to replace a difficult word with an easier one.",
      lessonTitle: "Asking for simpler wording",
      level: "A2",
      targetLanguage: "fr",
      unitCanDos: [],
      unitTitle: "Asking for simpler wording",
    },
  },
  {
    expectations: `Keeps "זה קרה" for "it happened" plus when and where, and "לפני" before the period for "há … atrás" ("לפני שנה"). The step lines are short Portuguese; the Hebrew sentences are from the lesson, with the pattern marked. ${SAME_TIP}`,
    id: "pt-he-lifnei",
    origin: "production",
    userInput: {
      learnerLanguage: "pt",
      lesson: {
        practice: [{ answer: "לפני", template: "זה קרה [BLANK] שנתיים, בטיול בירושלים" }],
        sentences: [
          {
            sentence: "זה קרה לפני שנה, בטיול בצפון",
            translation: "Isso aconteceu há um ano, numa viagem no norte",
          },
          {
            sentence: "הייתי שם יחד עם שני חברים",
            translation: "Eu estava lá junto com dois amigos",
          },
          {
            sentence: "בטיול פגשנו אנשים מקומיים",
            translation: "Na viagem, conhecemos pessoas da região",
          },
          {
            sentence: "איפה זה קרה ועם מי היית?",
            translation: "Onde isso aconteceu e com quem você estava?",
          },
        ],
        tip: {
          text: "Use `זה קרה` para dizer «isso aconteceu» e acrescente quando e onde aconteceu. Para dizer «há um ano», use `לפני שנה`: `לפני` vem antes do período. Não traduza o «há» do português palavra por palavra.",
          title: "Situar um acontecimento no tempo e no lugar",
        },
        words: [
          { translation: "isso aconteceu", word: "זה קרה" },
          { translation: "há um ano", word: "לפני שנה" },
          { translation: "na viagem", word: "בטיול" },
          { translation: "junto com", word: "יחד עם" },
        ],
      },
      lessonCanDo: null,
      lessonDescription:
        "Indicações de tempo, lugar e participantes situam uma experiência contada em hebraico.",
      lessonTitle: "Contexto de experiências passadas",
      level: "A2",
      targetLanguage: "he",
      unitCanDos: [],
      unitTitle: "Contexto de experiências passadas",
    },
  },
  {
    expectations: `Two steps: the imperfect for the background in progress ("Esperaba") and the preterite for the event ("Empezó"), each with its verb marked. Neither is crossed out, since both are correct; the English "was …-ing" comparison is at most a short line. ${SAME_TIP}`,
    id: "en-es-preterite-imperfect",
    origin: "production",
    userInput: {
      learnerLanguage: "en",
      lesson: {
        practice: [
          { answer: "esperaba", template: "Mientras yo [BLANK] en la parada, empezó a llover" },
          { answer: "llegó", template: "Al final, el Metrobús [BLANK] y pude subir" },
        ],
        sentences: [
          {
            sentence: "Mientras esperaba el Metrobús, empezó a llover",
            translation: "While I was waiting for the Metrobús, it started to rain",
          },
          {
            sentence: "De repente, me di cuenta de que no tenía paraguas",
            translation: "Suddenly, I realized I didn't have an umbrella",
          },
          {
            sentence: "Al final, el Metrobús llegó y pude subir",
            translation: "In the end, the Metrobús arrived and I was able to get on",
          },
        ],
        tip: {
          text: "Use the imperfect for an ongoing background: `Esperaba el Metrobús` means “I was waiting for the Metrobús.” Use the preterite for a completed event: `Empezó a llover` means “It started to rain.” English often uses “was” plus an -ing form for the background; in Spanish, the imperfect verb does that work.\n\n- `Esperaba el Metrobús`: I was waiting for the Metrobús\n- `Empezó a llover`: It started to rain",
          title: "Background and events in a story",
        },
        words: [
          { translation: "while", word: "mientras" },
          { translation: "suddenly", word: "de repente" },
          { translation: "to realize", word: "darse cuenta" },
          { translation: "in the end", word: "al final" },
        ],
      },
      lessonCanDo: null,
      lessonDescription:
        "The preterite and imperfect distinguish completed events from ongoing background in a story.",
      lessonTitle: "Preterite and imperfect in narratives",
      level: "B1",
      targetLanguage: "es",
      unitCanDos: [],
      unitTitle: "Preterite and imperfect in narratives",
    },
  },
];
