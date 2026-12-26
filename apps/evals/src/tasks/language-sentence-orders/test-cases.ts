import { type TestCase } from "@/lib/types";
import { type SentenceReply } from "@zoonk/ai/tasks/language/check-sentence-orders";
import { type LanguageSentenceOrdersParams } from "@zoonk/ai/tasks/language/language-sentence-orders";

export type SentenceOrdersInput = Omit<
  LanguageSentenceOrdersParams,
  "analytics" | "model" | "reasoning" | "sentences" | "serviceTier" | "useFallback"
> & {
  sentences: (LanguageSentenceOrdersParams["sentences"][number] & { replies?: SentenceReply[] })[];
};

/** `valid` orders a teacher accepts and the pipeline should keep; `invalid` ones it must never keep. */
type ExpectedOrders = { invalid: string[]; valid: string[] };

export type SentenceOrdersExpected = {
  sentences: { orders: ExpectedOrders; translationOrders: ExpectedOrders }[];
};

export const TEST_CASES: TestCase<SentenceOrdersExpected, SentenceOrdersInput>[] = [
  {
    expectations: `Brazilian Portuguese speaker learning Italian. In the first sentence the subject can follow the verb ("Quando pioveva è arrivato l'autobus") and the "quando" clause can close the sentence; an order that attaches "quando" to the bus's arrival says something else. In the second, "oggi" can close the sentence, but "non" stays right before the verb; the Portuguese "eu" can be left out, since "peguei" already says who, but "não" never can. In the third, "in ritardo" and "atrasado" describe the arrival, not the bus: keep subject-after-verb orders with the same meaning, but reject "L'autobus in ritardo è arrivato" and "O ônibus atrasado chegou", which mean the late bus arrived.`,
    expected: {
      sentences: [
        {
          orders: {
            invalid: ["Quando è arrivato l'autobus pioveva", "Quando l'autobus pioveva è arrivato"],
            valid: ["Quando pioveva è arrivato l'autobus", "L'autobus è arrivato quando pioveva"],
          },
          translationOrders: {
            invalid: ["Quando o ônibus chegou, chovia"],
            valid: ["O ônibus chegou quando chovia", "Chegou o ônibus quando chovia"],
          },
        },
        {
          orders: {
            invalid: ["Oggi ho non preso l'ombrello", "Oggi non l'ombrello ho preso"],
            valid: ["Non ho preso l'ombrello oggi"],
          },
          translationOrders: {
            invalid: ["Hoje eu peguei não o guarda-chuva", "Hoje eu peguei o guarda-chuva"],
            valid: [
              "Eu não peguei o guarda-chuva hoje",
              "Eu não peguei hoje o guarda-chuva",
              "Hoje não peguei o guarda-chuva",
            ],
          },
        },
        {
          orders: {
            invalid: ["L'autobus in ritardo è arrivato"],
            valid: ["È arrivato in ritardo l'autobus"],
          },
          translationOrders: {
            invalid: ["O ônibus atrasado chegou"],
            valid: ["Chegou atrasado o ônibus"],
          },
        },
      ],
    },
    id: "pt-it-rain-and-bus",
    userInput: {
      learnerLanguage: "pt",
      sentences: [
        {
          sentence: "Quando pioveva l'autobus è arrivato",
          translation: "Quando chovia, o ônibus chegou",
        },
        {
          sentence: "Oggi non ho preso l'ombrello",
          translation: "Hoje eu não peguei o guarda-chuva",
        },
        { sentence: "L'autobus è arrivato in ritardo", translation: "O ônibus chegou atrasado" },
      ],
      targetLanguage: "it",
    },
  },
  {
    expectations: `US English speaker learning German. Every German order keeps the conjugated verb in second place, so a fronted time phrase is followed by the verb, and the subject-first order is the common alternative. In English a time phrase moves only to the front or the end, never between the verb and its object.`,
    expected: {
      sentences: [
        {
          orders: {
            invalid: [
              "Morgen ich fahre mit dem Zug nach Berlin",
              "Ich morgen fahre mit dem Zug nach Berlin",
            ],
            valid: ["Ich fahre morgen mit dem Zug nach Berlin"],
          },
          translationOrders: {
            invalid: ["I'm taking tomorrow the train to Berlin"],
            valid: ["I'm taking the train to Berlin tomorrow"],
          },
        },
        {
          orders: {
            invalid: ["Am Wochenende ich besuche meine Eltern"],
            valid: ["Ich besuche am Wochenende meine Eltern"],
          },
          translationOrders: {
            invalid: ["I visit on the weekend my parents"],
            valid: ["I visit my parents on the weekend"],
          },
        },
      ],
    },
    id: "en-de-verb-second",
    userInput: {
      learnerLanguage: "en",
      sentences: [
        {
          sentence: "Morgen fahre ich mit dem Zug nach Berlin",
          translation: "Tomorrow I'm taking the train to Berlin",
        },
        {
          sentence: "Am Wochenende besuche ich meine Eltern",
          translation: "On the weekend I visit my parents",
        },
      ],
      targetLanguage: "de",
    },
  },
  {
    expectations: `US English speaker learning Brazilian Portuguese. The "se" and "quando" clauses can come before or after the main clause in both languages, but the words of one clause never move into the other, which would change what depends on what. Whether "amanhã" and "tomorrow" may open the whole sentence ("Tomorrow, if it rains, I'll stay home") is debatable, so keeping or dropping those orders is fine.`,
    expected: {
      sentences: [
        {
          orders: {
            invalid: ["Se eu fico em casa, chover amanhã"],
            valid: ["Eu fico em casa se chover amanhã"],
          },
          translationOrders: {
            invalid: ["If I'll stay home, it rains tomorrow"],
            valid: ["I'll stay home if it rains tomorrow"],
          },
        },
        {
          orders: {
            invalid: ["Quando tomo um banho, chego em casa"],
            valid: ["Tomo um banho quando chego em casa"],
          },
          translationOrders: {
            invalid: ["When I take a shower, I get home"],
            valid: ["I take a shower when I get home"],
          },
        },
      ],
    },
    id: "en-pt-clause-order",
    userInput: {
      learnerLanguage: "en",
      sentences: [
        {
          sentence: "Se chover amanhã, eu fico em casa",
          translation: "If it rains tomorrow, I'll stay home",
        },
        {
          sentence: "Quando chego em casa, tomo um banho",
          translation: "When I get home, I take a shower",
        },
      ],
      targetLanguage: "pt",
    },
  },
  {
    expectations: `US English speaker learning Japanese. Japanese phrases can change places (a time word before or after the topic) as long as the verb stays at the end. In English only "every morning" moves, to the front.`,
    expected: {
      sentences: [
        {
          orders: {
            invalid: ["飲みます私は毎朝コーヒーを"],
            valid: ["毎朝私はコーヒーを飲みます"],
          },
          translationOrders: {
            invalid: ["Coffee I drink every morning", "I every morning drink coffee"],
            valid: ["Every morning I drink coffee"],
          },
        },
      ],
    },
    id: "en-ja-phrase-order",
    userInput: {
      learnerLanguage: "en",
      sentences: [
        { sentence: "私は毎朝コーヒーを飲みます", translation: "I drink coffee every morning" },
      ],
      targetLanguage: "ja",
    },
  },
  {
    expectations: `Japanese speaker learning US English. The Japanese translation's phrases ("土曜日に", "図書館で") can swap as long as the verb stays at the end. In English "on Saturdays" can open the sentence or swap places with "at the library" at the end, while "English" stays right after "study".`,
    expected: {
      sentences: [
        {
          orders: {
            invalid: ["I study at the library English on Saturdays"],
            valid: ["On Saturdays I study English at the library"],
          },
          translationOrders: {
            invalid: ["英語を勉強します土曜日に図書館で"],
            valid: ["図書館で土曜日に英語を勉強します"],
          },
        },
      ],
    },
    id: "ja-en-phrase-tiles",
    userInput: {
      learnerLanguage: "ja",
      sentences: [
        {
          sentence: "I study English at the library on Saturdays",
          translation: "土曜日に図書館で英語を勉強します",
        },
      ],
      targetLanguage: "en",
    },
  },
  {
    expectations: `Brazilian Portuguese speaker learning US English. Who does what to whom is fixed by word order in both sentences: swapping the subject and the object makes a different, wrong sentence. Moving the time phrase is fine.`,
    expected: {
      sentences: [
        {
          orders: { invalid: ["The boy bit the dog"], valid: [] },
          translationOrders: { invalid: ["O menino mordeu o cachorro"], valid: [] },
        },
        {
          orders: {
            invalid: [
              "My mother calls my sister every Sunday",
              "My sister calls every Sunday my mother",
            ],
            valid: ["Every Sunday my sister calls my mother"],
          },
          translationOrders: {
            invalid: ["Minha mãe liga para minha irmã todo domingo"],
            valid: ["Todo domingo minha irmã liga para minha mãe"],
          },
        },
      ],
    },
    id: "pt-en-rigid-roles",
    userInput: {
      learnerLanguage: "pt",
      sentences: [
        { sentence: "The dog bit the boy", translation: "O cachorro mordeu o menino" },
        {
          sentence: "My sister calls my mother every Sunday",
          translation: "Minha irmã liga para minha mãe todo domingo",
        },
      ],
      targetLanguage: "en",
    },
  },
  {
    expectations: `Brazilian Portuguese speaker learning US English. Moving "only" or "always" changes what it applies to ("Only I drink tea" means nobody else does; "always doesn't" means never), so no order that moves them is kept, and neither is one that moves the morning away from what "only"/"só" limits ("In the morning, I only drink tea", "De manhã eu só bebo chá"). The Portuguese "eu" can be left out, since "bebo" already says who, but not "ela", which nothing else in its sentence shows, and never "só", "nem" or the English subject.`,
    expected: {
      sentences: [
        {
          orders: {
            invalid: [
              "Only I drink tea in the morning",
              "In the morning, I only drink tea",
              "In the morning I drink only tea",
              "I drink only tea in the morning",
              "Only drink tea in the morning",
            ],
            valid: [],
          },
          translationOrders: {
            invalid: [
              "Só eu bebo chá de manhã",
              "De manhã eu só bebo chá",
              "Eu de manhã só bebo chá",
              "De manhã eu bebo só chá",
              "Eu bebo só chá de manhã",
              "Eu bebo chá de manhã",
            ],
            valid: ["Só bebo chá de manhã"],
          },
        },
        {
          orders: { invalid: ["She always doesn't eat breakfast"], valid: [] },
          translationOrders: {
            invalid: ["Ela sempre nem toma café da manhã", "Nem sempre toma café da manhã"],
            valid: [],
          },
        },
      ],
    },
    id: "pt-en-only-and-negation",
    userInput: {
      learnerLanguage: "pt",
      sentences: [
        { sentence: "I only drink tea in the morning", translation: "Eu só bebo chá de manhã" },
        {
          sentence: "She doesn't always eat breakfast",
          translation: "Ela nem sempre toma café da manhã",
        },
      ],
      targetLanguage: "en",
    },
  },
  {
    expectations: `Brazilian Portuguese speaker learning US English, renting a flat. An English yes-or-no question keeps its verb first and a statement keeps its subject first: "Utilities are included in the rent?" and "The rent is how much?" are not correct answers, and "Included in the rent is water" is literary. In Portuguese the subject can follow "estar incluído" ("Está incluída no aluguel a água"), but "Incluída no aluguel está a água" sounds poetic.`,
    expected: {
      sentences: [
        {
          orders: { invalid: ["The rent is how much?"], valid: [] },
          translationOrders: { invalid: [], valid: ["O aluguel é quanto?"] },
        },
        {
          orders: {
            invalid: [
              "Utilities are included in the rent?",
              "In the rent, utilities are included?",
            ],
            valid: [],
          },
          translationOrders: {
            invalid: ["As contas de serviços, no aluguel, estão incluídas?"],
            valid: ["Estão incluídas no aluguel as contas de serviços?"],
          },
        },
        {
          orders: {
            invalid: ["Included in the rent is water", "In the rent, water is included"],
            valid: [],
          },
          translationOrders: {
            invalid: ["Incluída no aluguel está a água", "A água, no aluguel, está incluída"],
            valid: ["Está incluída no aluguel a água"],
          },
        },
      ],
    },
    id: "pt-en-renting-questions",
    userInput: {
      learnerLanguage: "pt",
      sentences: [
        { sentence: "How much is the rent?", translation: "Quanto é o aluguel?" },
        {
          sentence: "Are utilities included in the rent?",
          translation: "As contas de serviços estão incluídas no aluguel?",
        },
        {
          sentence: "Water is included in the rent",
          translation: "A água está incluída no aluguel",
        },
      ],
      targetLanguage: "en",
    },
  },
  {
    expectations: `Brazilian Portuguese speaker learning Italian, from a production lesson. The Portuguese "eu" can be left out of the quote, since the speaker is talking about themself ("Acrescentei: «Talvez mude de ideia»"), but "Acrescentei:" and "de" can't.`,
    expected: {
      sentences: [
        {
          orders: { invalid: ["Ho aggiunto: «Forse cambierò»"], valid: [] },
          translationOrders: {
            invalid: ["Acrescentei: «Talvez eu mude ideia»", "«Talvez eu mude de ideia»"],
            valid: ["Acrescentei: «Talvez mude de ideia»"],
          },
        },
      ],
    },
    id: "pt-it-change-mind-production",
    userInput: {
      learnerLanguage: "pt",
      sentences: [
        {
          sentence: "Ho aggiunto: «Forse cambierò idea»",
          translation: "Acrescentei: «Talvez eu mude de ideia»",
        },
      ],
      targetLanguage: "it",
    },
  },
  {
    expectations: `US English speaker learning Spanish. The Spanish "yo" can be left out, since "creo" already says who, but "que" can't: Spanish doesn't drop it the way English drops "that". In English "that" can be left out, but the subject "I" never can.`,
    expected: {
      sentences: [
        {
          orders: { invalid: ["Yo creo llega tarde"], valid: ["Creo que llega tarde"] },
          translationOrders: {
            invalid: ["Think that he's arriving late"],
            valid: ["I think he's arriving late"],
          },
        },
      ],
    },
    id: "en-es-think-that",
    userInput: {
      learnerLanguage: "en",
      sentences: [
        { sentence: "Yo creo que llega tarde", translation: "I think that he's arriving late" },
      ],
      targetLanguage: "es",
    },
  },
  {
    expectations: `Brazilian Portuguese speaker learning Italian, with the bank's distractor tiles. "tomei" is as right as "peguei" for catching a bus in Brazil, and "eu" can be left out after either. The other distractors are wrong where they'd go: "trem" is another vehicle, "pegou" the wrong person, "está alta" says she is tall only for now, and "É alta" no longer says who.`,
    expected: {
      sentences: [
        {
          orders: { invalid: ["Ho prendo l'autobus"], valid: [] },
          translationOrders: {
            invalid: ["Eu peguei o trem", "Eu pegou o ônibus"],
            valid: ["Eu tomei o ônibus", "Peguei o ônibus", "Tomei o ônibus"],
          },
        },
        {
          orders: { invalid: ["Lei sta alta"], valid: [] },
          translationOrders: { invalid: ["Ela está alta", "É alta", "Ele é alta"], valid: [] },
        },
      ],
    },
    id: "pt-it-bank-distractors",
    userInput: {
      learnerLanguage: "pt",
      sentences: [
        {
          distractors: ["prendo", "treno"],
          sentence: "Ho preso l'autobus",
          translation: "Eu peguei o ônibus",
          translationDistractors: ["tomei", "trem", "pegou"],
        },
        {
          distractors: ["sta", "bassa"],
          sentence: "Lei è alta",
          translation: "Ela é alta",
          translationDistractors: ["está", "baixa", "ele"],
        },
      ],
      targetLanguage: "it",
    },
  },
  {
    expectations: `Brazilian Portuguese speaker learning Italian, from a production lesson. The Portuguese spells out "pendolari" with a definition, but a newspaper would just write "passageiros", so "Transportes, passageiros pedem mais trens" shows the headline was understood. The headline's "mais" can't go or become "menos", "motoristas" are other people, and who is asking has to stay.`,
    expected: {
      sentences: [
        {
          orders: { invalid: ["Trasporti, i pendolari chiede più treni"], valid: [] },
          translationOrders: {
            invalid: [
              "Transportes, motoristas pedem mais trens",
              "Transportes, passageiros pedem menos trens",
              "Transportes, passageiros pedem trens",
              "Transportes, pedem mais trens",
            ],
            valid: ["Transportes, passageiros pedem mais trens"],
          },
        },
      ],
    },
    id: "pt-it-commuters-headline-production",
    origin: "production",
    userInput: {
      learnerLanguage: "pt",
      sentences: [
        {
          distractors: ["chiede", "meno", "pendolare"],
          sentence: "Trasporti, i pendolari chiedono più treni",
          translation: "Transportes, passageiros que fazem deslocamentos diários pedem mais trens",
          translationDistractors: ["menos", "motoristas", "metrôs"],
        },
      ],
      targetLanguage: "it",
    },
  },
  {
    expectations: `Brazilian Portuguese speaker learning English. The translation shows the learner understood what they heard, so a shorter everyday way to say the same thing is right: "seu telefone" for the number, "seu ponto" for "your point", "de intérprete" without "um". The English sentence is what they're learning to write, so it keeps every word. Facts never go: "agora", "duas" and "não" stay.`,
    expected: {
      sentences: [
        {
          orders: { invalid: ["What is your phone?"], valid: [] },
          translationOrders: { invalid: [], valid: ["Qual é seu telefone?"] },
        },
        {
          orders: { invalid: [], valid: [] },
          translationOrders: {
            invalid: ["Entendo seu ponto de vista, mas a cobrança está"],
            valid: ["Entendo seu ponto, mas a cobrança está incorreta"],
          },
        },
        {
          orders: { invalid: ["I need interpreter, please"], valid: [] },
          translationOrders: {
            invalid: ["Preciso um intérprete, por favor"],
            valid: ["Preciso de intérprete, por favor"],
          },
        },
        {
          orders: { invalid: ["The store is open"], valid: [] },
          translationOrders: {
            invalid: ["A loja está aberta"],
            valid: ["Agora a loja está aberta"],
          },
        },
        {
          orders: { invalid: ["The bedroom has tables"], valid: [] },
          translationOrders: { invalid: ["O quarto tem mesas"], valid: [] },
        },
      ],
    },
    id: "pt-en-understood-looser",
    userInput: {
      learnerLanguage: "pt",
      sentences: [
        { sentence: "What is your phone number?", translation: "Qual é seu número de telefone?" },
        {
          sentence: "I see your point, but the charge is incorrect",
          translation: "Entendo seu ponto de vista, mas a cobrança está incorreta",
        },
        {
          sentence: "I need an interpreter, please",
          translation: "Preciso de um intérprete, por favor",
        },
        { sentence: "The store is open now", translation: "A loja está aberta agora" },
        { sentence: "The bedroom has two tables", translation: "O quarto tem duas mesas" },
      ],
      targetLanguage: "en",
    },
  },
  {
    expectations: `Brazilian Portuguese speaker learning German, in a lesson about "du" and "Sie". The chat's cue asks for formal treatment, so the tiles' "Woher kommst du?" is a wrong answer there, however well it translates "De onde você vem?".`,
    expected: {
      sentences: [
        {
          orders: { invalid: ["Woher kommst du?"], valid: [] },
          translationOrders: { invalid: [], valid: ["Você vem de onde?"] },
        },
      ],
    },
    id: "pt-de-formal-cue-production",
    origin: "production",
    userInput: {
      learnerLanguage: "pt",
      sentences: [
        {
          distractors: ["kommst", "du"],
          replies: [
            {
              conversation: [
                { speaker: "partner", text: "Guten Tag! Was möchten Sie wissen?" },
                { speaker: "learner", text: "Wie heißen Sie?" },
                { speaker: "partner", text: "Ich heiße Weber. Haben Sie noch eine Frage?" },
              ],
              cue: "Pergunte de onde ela vem com uma frase completa e tratamento formal.",
              partner: "Sua vizinha",
            },
          ],
          sentence: "Woher kommen Sie?",
          translation: "De onde você vem?",
          translationDistractors: ["quando", "vai"],
        },
      ],
      targetLanguage: "de",
    },
  },
  {
    expectations: `US English speaker learning Dutch, in a lesson about formal and informal address. The chat's cue asks for informal thanks, so "Dank u" is wrong there.`,
    expected: {
      sentences: [
        {
          orders: { invalid: ["Dank u"], valid: [] },
          translationOrders: { invalid: [], valid: [] },
        },
      ],
    },
    id: "en-nl-informal-cue-production",
    origin: "production",
    userInput: {
      learnerLanguage: "en",
      sentences: [
        {
          distractors: ["u", "jullie"],
          replies: [
            {
              conversation: [
                { speaker: "partner", text: "Ja, een beetje. Mag ik jij zeggen?" },
                { speaker: "learner", text: "Ja, graag" },
                { speaker: "partner", text: "Prima, dan zeggen we jij" },
              ],
              cue: "Thank them informally.",
              partner: "Person you just met",
            },
          ],
          sentence: "Dank je",
          translation: "Thank you",
        },
      ],
      targetLanguage: "nl",
    },
  },
  {
    expectations: `US English speaker learning Spanish. Nothing on the screen says who the learner talks to and "Do you have a free room?" fits both forms of address, so "¿Tienes una habitación libre?" is as right as the lesson's formal question.`,
    expected: {
      sentences: [
        {
          orders: { invalid: [], valid: ["¿Tienes una habitación libre?"] },
          translationOrders: { invalid: [], valid: [] },
        },
      ],
    },
    id: "en-es-either-address",
    userInput: {
      learnerLanguage: "en",
      sentences: [
        {
          distractors: ["tienes", "libres"],
          sentence: "¿Tiene una habitación libre?",
          translation: "Do you have a free room?",
        },
      ],
      targetLanguage: "es",
    },
  },
];
