import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { type LanguageLessonCheckInput } from "./test-cases";

const italianGreetings: LanguageLessonCheckInput = {
  lesson: {
    conversation: null,
    description: "Diga bom dia e boa noite e pergunte, com educação, como a pessoa está",
    patternTable: null,
    practice: [
      {
        answer: "Buonasera",
        distractors: ["Buongiorno", "Buonanotte"],
        feedback:
          "Às oito da noite, ao chegar, diga “buonasera”. “Buonanotte” é só para se despedir antes de dormir.",
        question: "Você entra numa loja às oito da noite. O que diz?",
        template: "[BLANK], signora!",
      },
    ],
    sentences: [
      {
        distractors: ["sera", "grazie"],
        explanation: "“Signora” vem antes do sobrenome, como “senhora” em português.",
        romanization: null,
        sentence: "Buongiorno, signora Rossi",
        speakingPrompt: "Cumprimente a senhora Rossi de manhã.",
        translation: "Bom dia, senhora Rossi",
        translationDistractors: ["noite", "obrigada"],
      },
      {
        distractors: ["giorno", "grazie"],
        explanation:
          "“Come sta?” é a forma educada de perguntar como alguém está, para quem você não conhece bem.",
        romanization: null,
        sentence: "Buonasera, come sta?",
        speakingPrompt: null,
        translation: "Boa noite, como a senhora está?",
        translationDistractors: ["dia", "onde"],
      },
      {
        distractors: ["sera", "notte"],
        explanation: "“A domani” quer dizer “até amanhã”.",
        romanization: null,
        sentence: "Arrivederci, a domani",
        speakingPrompt: "Despeça-se de alguém dizendo “até logo, até amanhã”.",
        translation: "Até logo, até amanhã",
        translationDistractors: ["noite", "bom"],
      },
    ],
    summary: [
      "“Buongiorno” cumprimenta de manhã e até o meio da tarde.",
      "“Buonasera, come sta?” cumprimenta à noite e pergunta, com educação, como a pessoa está.",
    ],
    tip: {
      steps: [
        {
          marks: ["Buongiorno"],
          mistake: null,
          romanization: null,
          sentence: "Buongiorno, signore",
          text: "Até o meio da tarde, “buongiorno”.",
          translation: "Bom dia, senhor",
        },
        {
          marks: ["Buonasera"],
          mistake: null,
          romanization: null,
          sentence: "Buonasera, signora",
          text: "Depois, ao chegar ou sair, “buonasera”.",
          translation: "Boa noite, senhora",
        },
      ],
      title: "“Buongiorno” e “buonasera”",
    },
    words: [
      {
        distractors: ["buonasera", "grazie", "prego"],
        note: null,
        pronunciation: "buon-DJÔR-no",
        romanization: null,
        tip: "O “gi” soa como o “dj” de “adjetivo”.",
        translation: "bom dia",
        word: "buongiorno",
      },
      {
        distractors: ["buongiorno", "grazie", "prego"],
        note: "Use ao chegar ou ao sair, a partir do meio da tarde. Para se despedir antes de dormir, diga “buonanotte”.",
        pronunciation: "buo-na-SÊ-ra",
        romanization: null,
        tip: null,
        translation: "boa noite",
        word: "buonasera",
      },
      {
        distractors: ["Dove sta?", "Quanto costa?", "Che ore sono?"],
        note: "É a forma educada, para quem você não conhece bem.",
        pronunciation: "CÔ-me STA",
        romanization: null,
        tip: null,
        translation: "Como a senhora está?",
        word: "Come sta?",
      },
    ],
    writing: {
      answers: ["Buonasera, come sta?", "Buonasera, signora, come sta?"],
      keyPoints: ["Usa “buonasera”", "Usa “come sta”, a forma educada"],
      prompt: "Escreva para a senhora Rossi, à noite: “Boa noite, como a senhora está?”",
    },
  },
  writer: {
    learnerLanguage: "pt",
    lessonCanDo: "Cumprimentar alguém de manhã e à noite e perguntar como a pessoa está",
    lessonDescription: "Diga bom dia e boa noite e pergunte, com educação, como a pessoa está",
    lessonTitle: "Bom dia e boa noite",
    level: "A1",
    targetLanguage: "it",
    unitCanDos: ["Cumprimentar e se despedir", "Se apresentar"],
    unitTitle: "Primeiros encontros",
  },
};

const spanishSlowly: LanguageLessonCheckInput = {
  lesson: {
    conversation: null,
    description: "Ask a stranger to slow down or say it again",
    patternTable: null,
    practice: [
      {
        answer: "Puede",
        distractors: ["Puedes", "Puedo"],
        feedback:
          "With a doctor you just met, use “puede”, the polite form. “Puedes” is for friends, and “puedo” means “I can”.",
        question: "You're asking a doctor you just met to repeat something. Which word fits?",
        template: "¿[BLANK] repetir, por favor?",
      },
    ],
    sentences: [
      {
        distractors: ["sé", "quiero"],
        explanation: "“Perdón” is a polite way to get someone's attention or apologize.",
        romanization: null,
        sentence: "Perdón, no entiendo",
        speakingPrompt: "Apologize and tell a shop clerk you don't understand.",
        translation: "Sorry, I don't understand",
        translationDistractors: ["know", "want"],
      },
      {
        distractors: ["rápido", "comer"],
        explanation: "“Puede” is the polite form you use with someone you don't know.",
        romanization: null,
        sentence: "¿Puede hablar más despacio, por favor?",
        speakingPrompt: null,
        translation: "Can you speak more slowly, please?",
        translationDistractors: ["fast", "eat"],
      },
      {
        distractors: ["mañana", "gracias"],
        explanation: "“Otra vez” means “again”, literally “another time”.",
        romanization: null,
        sentence: "Otra vez, por favor",
        speakingPrompt: null,
        translation: "Again, please",
        translationDistractors: ["tomorrow", "thanks"],
      },
    ],
    summary: [
      "“¿Puede hablar más despacio?” politely asks someone to slow down.",
      "“¿Puede repetir?” and “Otra vez, por favor” ask someone to say it again.",
    ],
    tip: {
      steps: [
        {
          marks: ["Puede"],
          mistake: null,
          romanization: null,
          sentence: "¿Puede repetir, por favor?",
          text: "With a clerk or a doctor, start with “¿Puede…?”",
          translation: "Can you repeat that, please?",
        },
        {
          marks: ["hablar"],
          mistake: null,
          romanization: null,
          sentence: "¿Puede hablar más despacio?",
          text: "Then the verb in its basic form.",
          translation: "Can you speak more slowly?",
        },
      ],
      title: "Polite requests with “puede”",
    },
    words: [
      {
        distractors: ["más rápido", "más alto", "más tarde"],
        note: null,
        pronunciation: "mahs dehs-PAH-syoh",
        romanization: null,
        tip: null,
        translation: "more slowly",
        word: "más despacio",
      },
      {
        distractors: ["¿Puede pagar?", "¿Puede esperar?", "¿Puede venir?"],
        note: "It's the polite form, for someone you don't know.",
        pronunciation: "PWEH-deh rreh-peh-TEER",
        romanization: null,
        tip: "Roll the r at the start of “repetir”.",
        translation: "Can you repeat that? (to a stranger)",
        word: "¿Puede repetir?",
      },
      {
        distractors: ["otra cosa", "por favor", "más tarde"],
        note: null,
        pronunciation: "OH-trah BEHS",
        romanization: null,
        tip: "Say the v like a soft English b.",
        translation: "again",
        word: "otra vez",
      },
    ],
    writing: {
      answers: [
        "¿Puede hablar más despacio, por favor?",
        "¿Podría hablar más despacio, por favor?",
      ],
      keyPoints: ["Uses the polite “puede” or “podría”", "Uses “más despacio”"],
      prompt: "Write to a hotel receptionist: “Can you speak more slowly, please?”",
    },
  },
  writer: {
    learnerLanguage: "en",
    lessonCanDo: "Ask someone to repeat or speak more slowly",
    lessonDescription: "Ask a stranger to slow down or say it again",
    lessonTitle: "Can you speak more slowly?",
    level: "A1",
    targetLanguage: "es",
    unitCanDos: ["Greet people", "Ask for help when you don't understand"],
    unitTitle: "First conversations",
  },
};

const englishIntroductions: LanguageLessonCheckInput = {
  lesson: {
    conversation: null,
    description: "Apresente-se: diga seu nome e de onde você é",
    patternTable: null,
    practice: [
      {
        answer: "from",
        distractors: ["in", "at"],
        feedback: "“From” diz de onde você é. “In” diria onde você está agora.",
        question: "Complete para dizer que você é do Brasil.",
        template: "I'm [BLANK] Brazil",
      },
    ],
    sentences: [
      {
        distractors: ["your", "his"],
        explanation: "Em inglês, “my name is” vem antes do nome, como em português.",
        romanization: null,
        sentence: "My name is Ana",
        speakingPrompt: "Diga que seu nome é Ana.",
        translation: "Meu nome é Ana",
        translationDistractors: ["seu", "dele"],
      },
      {
        distractors: ["see", "thank"],
        explanation: "“Nice to meet you” é o que se diz ao conhecer alguém.",
        romanization: null,
        sentence: "Nice to meet you, Tom",
        speakingPrompt: null,
        translation: "Prazer em te conhecer, Tom",
        translationDistractors: ["ver", "obrigado"],
      },
      {
        distractors: ["in", "to"],
        explanation: "Use “from” para dizer de onde você é.",
        romanization: null,
        sentence: "I'm from Brazil",
        speakingPrompt: "Diga que você é do Brasil.",
        translation: "Eu sou do Brasil",
        translationDistractors: ["no", "para"],
      },
    ],
    summary: [
      "“My name is Ana” diz o seu nome.",
      "“I'm from Brazil” diz de onde você é.",
      "“Nice to meet you” responde quando alguém se apresenta.",
    ],
    tip: {
      steps: [
        {
          marks: ["I'm from"],
          mistake: null,
          romanization: null,
          sentence: "I'm from Brazil",
          text: "Para dizer o país, use “I'm from”.",
          translation: "Eu sou do Brasil",
        },
        {
          marks: ["I'm from"],
          mistake: null,
          romanization: null,
          sentence: "I'm from São Paulo",
          text: "Para a cidade, a mesma forma.",
          translation: "Eu sou de São Paulo",
        },
      ],
      title: "Dizer de onde você é",
    },
    words: [
      {
        distractors: ["your name is", "his name is", "I'm from"],
        note: null,
        pronunciation: "mai NEIM iz",
        romanization: null,
        tip: null,
        translation: "meu nome é",
        word: "my name is",
      },
      {
        distractors: ["see you later", "thank you", "excuse me"],
        note: null,
        pronunciation: "NAIS tu MIT iu",
        romanization: null,
        tip: null,
        translation: "prazer em te conhecer",
        word: "nice to meet you",
      },
      {
        distractors: ["I'm going to", "I'm at", "I'm with"],
        note: null,
        pronunciation: "AIM FRAM",
        romanization: null,
        tip: "No “r” de “from”, a língua se curva para trás sem tocar o céu da boca.",
        translation: "eu sou de",
        word: "I'm from",
      },
    ],
    writing: {
      answers: [
        "My name is Ana, and I'm from Brazil.",
        "My name is Ana. I'm from Brazil.",
        "My name is Ana and I am from Brazil.",
      ],
      keyPoints: ["Usa “my name is”", "Usa “from” antes de “Brazil”"],
      prompt: "Escreva para um colega novo: “Meu nome é Ana e eu sou do Brasil.”",
    },
  },
  writer: {
    learnerLanguage: "pt",
    lessonCanDo: "Dizer seu nome e de onde você é",
    lessonDescription: "Apresente-se: diga seu nome e de onde você é",
    lessonTitle: "Prazer, meu nome é…",
    level: "A1",
    targetLanguage: "en",
    unitCanDos: ["Cumprimentar pessoas", "Se apresentar"],
    unitTitle: "Primeiros contatos",
  },
};

const italianPastWeather: LanguageLessonCheckInput = {
  lesson: {
    conversation: null,
    description: "Conte como estava o tempo num dia que já passou: chuva, sol, frio",
    patternTable: null,
    practice: [
      {
        answer: "pioveva",
        distractors: ["piove", "pioverà"],
        feedback: "Para descrever o tempo de ontem, use o imperfeito: “pioveva”.",
        question: "Como estava o tempo ontem à tarde?",
        template: "Ieri pomeriggio [BLANK] e siamo rimasti a casa",
      },
    ],
    sentences: [
      {
        distractors: ["piove", "caldo"],
        explanation:
          "O imperfeito “pioveva” descreve como estava o tempo, como “chovia” em português.",
        romanization: null,
        sentence: "Ieri pioveva e faceva freddo",
        speakingPrompt: "Conte que ontem chovia e fazia frio.",
        translation: "Ontem chovia e fazia frio",
        translationDistractors: ["chove", "calor"],
      },
      {
        distractors: ["c'è", "pioverà"],
        explanation: "“C'era il sole” é o jeito comum de dizer que fazia sol.",
        romanization: null,
        sentence: "Domenica c'era il sole",
        speakingPrompt: null,
        translation: "No domingo fazia sol",
        translationDistractors: ["faz", "choverá"],
      },
      {
        distractors: ["neve", "nevica"],
        explanation: "“Nevicava” é o imperfeito de “nevicare”, nevar.",
        romanization: null,
        sentence: "Sabato nevicava in montagna",
        speakingPrompt: null,
        translation: "No sábado nevava na montanha",
        translationDistractors: ["neva", "praia"],
      },
    ],
    summary: [
      "“Pioveva” diz que chovia.",
      "“Faceva freddo” diz que fazia frio.",
      "“C'era il sole” diz que fazia sol.",
    ],
    tip: {
      steps: [
        {
          marks: ["faceva"],
          mistake: null,
          romanization: null,
          sentence: "Ieri faceva caldo",
          text: "Tempo de um dia que passou: imperfeito.",
          translation: "Ontem fazia calor",
        },
        {
          marks: ["pioveva"],
          mistake: null,
          romanization: null,
          sentence: "Lunedì pioveva",
          text: "Como em português: “chovia”, “pioveva”.",
          translation: "Na segunda chovia",
        },
      ],
      title: "O imperfeito para o tempo",
    },
    words: [
      {
        distractors: ["nevicava", "piove", "pioverà"],
        note: null,
        pronunciation: "pio-VÊ-va",
        romanization: null,
        tip: null,
        translation: "chovia",
        word: "pioveva",
      },
      {
        distractors: ["faceva caldo", "fa freddo", "farà freddo"],
        note: null,
        pronunciation: "fa-TCHÊ-va FRÊD-do",
        romanization: null,
        tip: "Segure o “d” duplo de “freddo” um instante a mais.",
        translation: "fazia frio",
        word: "faceva freddo",
      },
      {
        distractors: ["c'è il sole", "c'era la luna", "ci sarà il sole"],
        note: null,
        pronunciation: "TCHÉ-ra il SÔ-le",
        romanization: null,
        tip: null,
        translation: "fazia sol",
        word: "c'era il sole",
      },
    ],
    writing: {
      answers: ["Ieri faceva freddo e pioveva.", "Ieri pioveva e faceva freddo."],
      keyPoints: ["Usa o imperfeito “faceva” e “pioveva”"],
      prompt: "Escreva para uma amiga: “Ontem fazia frio e chovia.”",
    },
  },
  writer: {
    learnerLanguage: "pt",
    lessonCanDo: "Dizer como estava o tempo ontem ou na semana passada",
    lessonDescription: "Conte como estava o tempo num dia que já passou: chuva, sol, frio",
    lessonTitle: "Como estava o tempo",
    level: "A2",
    targetLanguage: "it",
    unitCanDos: ["Falar do tempo de hoje", "Contar como foi um passeio"],
    unitTitle: "O tempo e os passeios",
  },
};

const italianFurniture: LanguageLessonCheckInput = {
  lesson: {
    conversation: null,
    description: "Diga onde estão móveis e objetos da casa: em cima ou embaixo",
    patternTable: null,
    practice: [
      {
        answer: "sotto",
        distractors: ["sopra", "dietro"],
        feedback: "“Sotto” é “embaixo de”. “Sopra” é “em cima de”, e “dietro” é “atrás de”.",
        question: "O gato está embaixo da cama. Complete.",
        template: "Il gatto è [BLANK] il letto.",
      },
    ],
    sentences: [
      {
        distractors: ["sotto", "sedia"],
        explanation:
          "“Sopra” quer dizer “em cima de”. Depois vem o objeto com o artigo: “il tavolo”.",
        romanization: null,
        sentence: "La lampada è sopra il tavolo",
        speakingPrompt: "Diga que a luminária está em cima da mesa.",
        translation: "A luminária está em cima da mesa",
        translationDistractors: ["embaixo", "cadeira"],
      },
      {
        distractors: ["sopra", "tavolo"],
        explanation: "“Sotto” quer dizer “embaixo de”.",
        romanization: null,
        sentence: "Il gatto è sotto il letto",
        speakingPrompt: null,
        translation: "O gato está embaixo da cama",
        translationDistractors: ["em cima", "mesa"],
      },
      {
        distractors: ["sotto", "letto"],
        explanation: "Com mais de uma coisa, use “sono” em vez de “è”.",
        romanization: null,
        sentence: "Le chiavi sono sopra la sedia",
        speakingPrompt: "Diga que as chaves estão em cima da cadeira.",
        translation: "As chaves estão em cima da cadeira",
        translationDistractors: ["embaixo", "cama"],
      },
    ],
    summary: [
      "“La lampada è sopra il tavolo” diz que a luminária está em cima da mesa.",
      "“Il gatto è sotto il letto” diz que o gato está embaixo da cama.",
    ],
    tip: {
      steps: [
        {
          marks: ["è sopra"],
          mistake: null,
          romanization: null,
          sentence: "La lampada è sopra il tavolo",
          text: "Em cima de: “è sopra” e o objeto.",
          translation: "A luminária está em cima da mesa",
        },
        {
          marks: ["è sotto"],
          mistake: null,
          romanization: null,
          sentence: "Il gatto è sotto il tavolo",
          text: "Embaixo de: “è sotto” e o objeto.",
          translation: "O gato está embaixo da mesa",
        },
      ],
      title: "“Sopra” e “sotto”",
    },
    words: [
      {
        distractors: ["sotto", "dietro", "accanto"],
        note: null,
        pronunciation: "SÔ-pra",
        romanization: null,
        tip: null,
        translation: "em cima de",
        word: "sopra",
      },
      {
        distractors: ["sopra", "dietro", "vicino"],
        note: null,
        pronunciation: "SÔT-to",
        romanization: null,
        tip: "O “tt” é dobrado: segure o t um instante antes de soltar.",
        translation: "embaixo de",
        word: "sotto",
      },
      {
        distractors: ["la sedia", "il tavolo", "il letto"],
        note: null,
        pronunciation: "la LÁM-pa-da",
        romanization: null,
        tip: "Diga o “a” aberto, como em “lá”, e feche os lábios no “m”, sem anasalar o “a” como em “lâmpada”.",
        translation: "a luminária",
        word: "la lampada",
      },
    ],
    writing: {
      answers: ["Il gatto è sotto il tavolo."],
      keyPoints: ["Usa “sotto” para “embaixo de”"],
      prompt: "Escreva: “O gato está embaixo da mesa.”",
    },
  },
  writer: {
    learnerLanguage: "pt",
    lessonCanDo: "Dizer se uma coisa está em cima ou embaixo de outra",
    lessonDescription: "Diga onde estão móveis e objetos da casa: em cima ou embaixo",
    lessonTitle: "Onde estão as coisas",
    level: "A1",
    targetLanguage: "it",
    unitCanDos: ["Descrever os cômodos da casa", "Dizer onde estão as coisas"],
    unitTitle: "A casa",
  },
};

const swedishNames: LanguageLessonCheckInput = {
  lesson: {
    conversation: null,
    description: "Give your name with “heter” and ask for someone else's",
    patternTable: null,
    practice: [
      {
        answer: "heter",
        distractors: ["har", "bor"],
        feedback: "“Heter” gives a name. “Har” means “have”, and “bor” means “live”.",
        question: "Say that your name is Anna.",
        template: "Jag [BLANK] Anna.",
      },
    ],
    sentences: [
      {
        distractors: ["har", "du"],
        explanation: "“Jag heter” means “my name is”, word for word “I am called”.",
        romanization: null,
        sentence: "Jag heter Anna",
        speakingPrompt: "Say: “My name is Anna.”",
        translation: "My name is Anna",
        translationDistractors: ["live", "have"],
      },
      {
        distractors: ["jag", "bor"],
        explanation: "To ask a name, start with “vad” (what): “Vad heter du?”",
        romanization: null,
        sentence: "Vad heter du?",
        speakingPrompt: "Ask: “What's your name?”",
        translation: "What's your name?",
        translationDistractors: ["where", "live"],
      },
      {
        distractors: ["hon", "har"],
        explanation: "“Han” means “he”: “Han heter Erik” is “His name is Erik”.",
        romanization: null,
        sentence: "Han heter Erik",
        speakingPrompt: null,
        translation: "His name is Erik",
        translationDistractors: ["her", "lives"],
      },
    ],
    summary: [
      "“Jag heter Anna” says your name is Anna.",
      "“Vad heter du?” asks someone their name.",
    ],
    tip: {
      steps: [
        {
          marks: ["heter"],
          mistake: null,
          romanization: null,
          sentence: "Jag heter Anna",
          text: "Give your name with “heter”.",
          translation: "My name is Anna",
        },
        {
          marks: ["heter"],
          mistake: null,
          romanization: null,
          sentence: "Han heter Erik",
          text: "It's the same word for everyone.",
          translation: "His name is Erik",
        },
      ],
      title: "Names with “heter”",
    },
    words: [
      {
        distractors: ["har", "bor", "är"],
        note: null,
        pronunciation: "HAY-ter",
        romanization: null,
        tip: "Hold the “ay” long and steady, without sliding into “ee” at the end the way English “hay” does.",
        translation: "is called",
        word: "heter",
      },
      {
        distractors: ["du", "han", "hon"],
        note: null,
        pronunciation: "YAHG",
        romanization: null,
        tip: null,
        translation: "I",
        word: "jag",
      },
      {
        distractors: ["var", "vem", "när"],
        note: null,
        pronunciation: "VAHD",
        romanization: null,
        tip: null,
        translation: "what",
        word: "vad",
      },
    ],
    writing: {
      answers: ["Vad heter du?"],
      keyPoints: ["Starts with “vad”", "Uses “heter”"],
      prompt: "Write: “What's your name?”",
    },
  },
  writer: {
    learnerLanguage: "en",
    lessonCanDo: "Say your name and ask someone theirs",
    lessonDescription: "Give your name with “heter” and ask for someone else's",
    lessonTitle: "Saying names",
    level: "A1",
    targetLanguage: "sv",
    unitCanDos: ["Greet people", "Introduce yourself"],
    unitTitle: "Meeting people",
  },
};

export const LANGUAGE_LESSONS = {
  englishIntroductions,
  italianFurniture,
  italianGreetings,
  italianPastWeather,
  spanishSlowly,
  swedishNames,
};

export function plantSlip(
  base: LanguageLessonCheckInput,
  edit: (lesson: LanguageLessonContent) => LanguageLessonContent,
): LanguageLessonCheckInput {
  return { ...base, lesson: edit(structuredClone(base.lesson)) };
}

export function patchAt<Item>(items: readonly Item[], index: number, patch: Partial<Item>): Item[] {
  return items.map((item, position) => (position === index ? { ...item, ...patch } : item));
}
