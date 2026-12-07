import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { type LanguageLessonCheckInput } from "./test-cases";

type Word = LanguageLessonContent["words"][number];
type Sentence = LanguageLessonContent["sentences"][number];

type SmallLesson = Pick<LanguageLessonContent, "practice" | "summary" | "tip" | "writing"> & {
  sentence: Omit<Sentence, "romanization"> & { romanization?: string };
  words: (Omit<Word, "note" | "romanization"> & { romanization?: string })[];
};

function toLesson({ sentence, words, ...lesson }: SmallLesson): LanguageLessonContent {
  return {
    ...lesson,
    dialogue: null,
    patternTable: null,
    sentences: [{ romanization: null, ...sentence }],
    words: words.map((word) => ({ note: null, romanization: null, ...word })),
  };
}

const portugueseToEnglish: LanguageLessonCheckInput = {
  lesson: toLesson({
    practice: [
      {
        answer: "on",
        distractors: ["in", "at"],
        feedback: "Com dias da semana, use “on”: “on Thursday”.",
        question: null,
        template: "We work together [BLANK] Thursday.",
      },
    ],
    sentence: {
      distractors: ["works", "in"],
      explanation: "“Together” vem depois do verbo, como “juntos” em português.",
      sentence: "My brother and I work together",
      speakingPrompt: "Conte que você e seu irmão trabalham juntos.",
      translation: "Meu irmão e eu trabalhamos juntos",
      translationDistractors: ["trabalha", "minha"],
    },
    summary: ["“My brother and I work together” conta que você trabalha com seu irmão."],
    tip: {
      examples: [
        { sentence: "I work on Thursday", translation: "Eu trabalho na quinta-feira" },
        { sentence: "We cook on Sunday", translation: "Nós cozinhamos no domingo" },
      ],
      text: "Para dizer em que dia algo acontece, use `on` antes do dia da semana, que sempre começa com letra maiúscula em inglês.",
      title: "“On” com os dias da semana",
    },
    words: [
      {
        distractors: ["my sister", "my father", "my friend"],
        pronunciation: "mai BRÂ-der",
        tip: "No “th” de “brother”, comece pelo som de d e encoste a ponta da língua nos dentes de cima, deixando o ar passar.",
        translation: "meu irmão",
        word: "my brother",
      },
      {
        distractors: ["alone", "always", "again"],
        pronunciation: "ta-GUÉ-der",
        tip: "Faça o d de “der” mais suave, com a ponta da língua encostada nos dentes de cima.",
        translation: "juntos",
        word: "together",
      },
      {
        distractors: ["Tuesday", "Friday", "Sunday"],
        pronunciation: "THÊRZ-dei",
        tip: "No “th”, ponha a ponta da língua entre os dentes e sopre, sem usar a voz.",
        translation: "quinta-feira",
        word: "Thursday",
      },
    ],
    writing: {
      answers: ["My brother and I work together.", "I work together with my brother."],
      keyPoints: ["Usa “work” sem “s”"],
      prompt: "Escreva em inglês: “Meu irmão e eu trabalhamos juntos.”",
    },
  }),
  writer: {
    learnerLanguage: "pt",
    lessonCanDo: "Contar com quem você trabalha e em que dia",
    lessonDescription: "Diga com quem da família você trabalha e quando",
    lessonTitle: "Trabalhando em família",
    level: "A1",
    targetLanguage: "en",
    unitCanDos: ["Falar da família", "Falar da semana"],
    unitTitle: "Família e rotina",
  },
};

const spanishToEnglish: LanguageLessonCheckInput = {
  lesson: toLesson({
    practice: [
      {
        answer: "is",
        distractors: ["are", "am"],
        feedback: "Con una sola persona se usa «is».",
        question: null,
        template: "This [BLANK] my mother.",
      },
    ],
    sentence: {
      distractors: ["are", "am"],
      explanation:
        "«This is» presenta a una persona, igual que «esta es», y no cambia para un hombre.",
      sentence: "This is my mother",
      speakingPrompt: "Presenta a tu mamá.",
      translation: "Esta es mi mamá",
      translationDistractors: ["papá", "son"],
    },
    summary: ["«This is my mother» presenta a tu mamá."],
    tip: {
      examples: [
        { sentence: "This is my father", translation: "Este es mi papá" },
        { sentence: "This is my sister", translation: "Esta es mi hermana" },
      ],
      text: "Para presentar a alguien, di `this is` y quién es. Sirve igual para un hombre o una mujer.",
      title: "Presentar a alguien con «this is»",
    },
    words: [
      {
        distractors: ["my father", "my sister", "my aunt"],
        pronunciation: "mai MA-der",
        tip: "La «th» de «mother» suena como la d suave de «nada», con la punta de la lengua entre los dientes.",
        translation: "mi mamá",
        word: "my mother",
      },
      {
        distractors: ["very old", "very tall", "very tired"],
        pronunciation: "VE-ri NAIS",
        tip: "Para la «v» de «very», apoya los dientes de arriba en el labio de abajo, sin juntar los labios.",
        translation: "muy amable",
        word: "very nice",
      },
    ],
    writing: {
      answers: ["This is my mother.", "This is my mom."],
      keyPoints: ["Usa «this is»"],
      prompt: "Escribe en inglés: «Esta es mi mamá.»",
    },
  }),
  writer: {
    learnerLanguage: "es",
    lessonCanDo: "Presentar a una persona de tu familia",
    lessonDescription: "Presenta a tu mamá y di cómo es",
    lessonTitle: "Presentar a tu familia",
    level: "A1",
    targetLanguage: "en",
    unitCanDos: ["Presentar a otras personas"],
    unitTitle: "La familia",
  },
};

const frenchToEnglish: LanguageLessonCheckInput = {
  lesson: toLesson({
    practice: [
      {
        answer: "These",
        distractors: ["This", "That"],
        feedback: "« Shoes » est au pluriel, donc on dit « these ».",
        question: null,
        template: "[BLANK] shoes are cheap.",
      },
    ],
    sentence: {
      distractors: ["this", "is"],
      explanation: "L'adjectif « cheap » ne change pas au pluriel.",
      sentence: "These shoes are cheap",
      speakingPrompt: "Dites que ces chaussures ne coûtent pas cher.",
      translation: "Ces chaussures sont bon marché",
      translationDistractors: ["cette", "est"],
    },
    summary: ["« These shoes are cheap » dit que des chaussures ne coûtent pas cher."],
    tip: {
      examples: [
        { sentence: "This shirt is cheap", translation: "Cette chemise est bon marché" },
        { sentence: "These socks are cheap", translation: "Ces chaussettes sont bon marché" },
      ],
      text: "`This` montre une seule chose près de vous, `these` en montre plusieurs. Il n'y a pas de forme différente pour le masculin et le féminin.",
      title: "« This » et « these »",
    },
    words: [
      {
        distractors: ["how many", "how long", "how old"],
        pronunciation: "HAOU MATCH",
        tip: "Soufflez un peu d'air au début de « how », comme pour faire de la buée sur une vitre.",
        translation: "combien (pour un prix)",
        word: "how much",
      },
      {
        distractors: ["these shirts", "this hat", "this coat"],
        pronunciation: "DISS CHEURT",
        tip: "Adoucissez le « d » de « this » en glissant le bout de la langue entre les dents.",
        translation: "cette chemise",
        word: "this shirt",
      },
      {
        distractors: ["expensive", "heavy", "new"],
        pronunciation: "TCHIP",
        tip: "Allongez la voyelle de « cheap » : plus courte, elle fait penser à « chip ».",
        translation: "bon marché",
        word: "cheap",
      },
      {
        distractors: ["shirts", "socks", "hats"],
        pronunciation: "CHOUZ",
        tip: null,
        translation: "des chaussures",
        word: "shoes",
      },
    ],
    writing: {
      answers: ["This shirt is cheap.", "This shirt's cheap.", "This shirt is inexpensive."],
      keyPoints: ["Utilise « this » avec un nom au singulier"],
      prompt: "Écrivez en anglais : « Cette chemise est bon marché. »",
    },
  }),
  writer: {
    learnerLanguage: "fr",
    lessonCanDo: "Demander un prix et dire que ce n'est pas cher",
    lessonDescription: "Demandez le prix de chaussures dans un magasin",
    lessonTitle: "Demander un prix",
    level: "A1",
    targetLanguage: "en",
    unitCanDos: ["Faire des achats"],
    unitTitle: "Dans un magasin",
  },
};

const germanToEnglish: LanguageLessonCheckInput = {
  lesson: toLesson({
    practice: [
      {
        answer: "works",
        distractors: ["work", "working"],
        feedback: "Nach „she“ bekommt das Verb ein -s.",
        question: null,
        template: "She [BLANK] very well.",
      },
    ],
    sentence: {
      distractors: ["likes", "me"],
      explanation: "Nach „I“ hat das Verb keine Endung.",
      sentence: "I like my job",
      speakingPrompt: "Sag, dass du deine Arbeit magst.",
      translation: "Ich mag meine Arbeit",
      translationDistractors: ["magst", "dein"],
    },
    summary: ["„I like my job“ sagt, dass du deine Arbeit magst."],
    tip: {
      examples: [
        { sentence: "She works here", translation: "Sie arbeitet hier" },
        { sentence: "I work here", translation: "Ich arbeite hier" },
      ],
      text: "Bei `he`, `she` und `it` bekommt das Verb in der Gegenwart ein -s. Bei `I`, `you`, `we` und `they` bleibt es ohne Endung.",
      title: "Das -s bei „he“, „she“ und „it“",
    },
    words: [
      {
        distractors: ["I sleep", "I cook", "I read"],
        pronunciation: "ai UÖRK",
        tip: "Runde am Anfang von „work“ die Lippen wie bei einem kurzen u, das gleich in den nächsten Laut gleitet.",
        translation: "ich arbeite",
        word: "I work",
      },
      {
        distractors: ["very late", "very little", "very slowly"],
        pronunciation: "WÄ-ri UÄLL",
        tip: "„Very“ beginnt wie „Wasser“, „well“ dagegen mit runden Lippen, ohne dass die Zähne die Lippe berühren.",
        translation: "sehr gut",
        word: "very well",
      },
    ],
    writing: {
      answers: ["I like my job.", "I like my work."],
      keyPoints: ["Benutzt „like“ ohne -s"],
      prompt: "Schreib auf Englisch: „Ich mag meine Arbeit.“",
    },
  }),
  writer: {
    learnerLanguage: "de",
    lessonCanDo: "Sagen, wie dir deine Arbeit gefällt",
    lessonDescription: "Sprich kurz über deine Arbeit",
    lessonTitle: "Über die Arbeit sprechen",
    level: "A1",
    targetLanguage: "en",
    unitCanDos: ["Sich vorstellen", "Über die Arbeit sprechen"],
    unitTitle: "Arbeit und Alltag",
  },
};

const turkishToEnglish: LanguageLessonCheckInput = {
  lesson: toLesson({
    practice: [
      {
        answer: "want",
        distractors: ["wants", "wanting"],
        feedback: "“I” ile fiil ek almaz.",
        question: null,
        template: "I [BLANK] orange juice.",
      },
    ],
    sentence: {
      distractors: ["wants", "jam"],
      explanation: "İngilizcede fiil, özneden hemen sonra gelir; Türkçede ise cümlenin sonundadır.",
      sentence: "I want cheese",
      speakingPrompt: "Peynir istediğini söyle.",
      translation: "Peynir istiyorum",
      translationDistractors: ["istiyor", "reçel"],
    },
    summary: ["“I want cheese” ile peynir istediğini söylersin."],
    tip: {
      examples: [
        { sentence: "I want butter", translation: "Tereyağı istiyorum" },
        { sentence: "We want jam", translation: "Reçel istiyoruz" },
      ],
      text: "Ne istediğini söylemek için önce `I want` de, sonra istediğin şeyi ekle.",
      title: "“I want” ile istemek",
    },
    words: [
      {
        distractors: ["bread", "butter", "honey"],
        pronunciation: "ÇİİZ",
        tip: null,
        translation: "peynir",
        word: "cheese",
      },
      {
        distractors: ["butter", "salt", "honey"],
        pronunciation: "CEM",
        tip: "“Jam” derken ağzını Türkçedeki “e”den biraz daha fazla aç.",
        translation: "reçel",
        word: "jam",
      },
    ],
    writing: {
      answers: ["I want jam.", "I want some jam."],
      keyPoints: ["“I want” ile başlar"],
      prompt: "İngilizce yaz: “Reçel istiyorum.”",
    },
  }),
  writer: {
    learnerLanguage: "tr",
    lessonCanDo: "Kahvaltıda ne istediğini söylemek",
    lessonDescription: "Kahvaltıda istediğin yiyecekleri söyle",
    lessonTitle: "Kahvaltıda",
    level: "A1",
    targetLanguage: "en",
    unitCanDos: ["Yiyecek ve içecek istemek"],
    unitTitle: "Yemek",
  },
};

const portugueseToJapanese: LanguageLessonCheckInput = {
  lesson: toLesson({
    practice: [
      {
        answer: "です",
        distractors: ["ます", "を"],
        feedback: "「です」 fecha a frase e funciona como «é».",
        question: null,
        template: "これは本[BLANK]",
      },
    ],
    sentence: {
      distractors: ["を", "ます"],
      explanation: "「です」 funciona como «é» e vem no fim da frase.",
      romanization: "Kore wa hon desu",
      sentence: "これは本です",
      speakingPrompt: "Diga que isto é um livro.",
      translation: "Isto é um livro",
      translationDistractors: ["flor", "são"],
    },
    summary: ["「これは本です」 diz que isto é um livro."],
    tip: {
      examples: [
        { sentence: "これは本です", translation: "Isto é um livro" },
        { sentence: "これは花です", translation: "Isto é uma flor" },
      ],
      text: "`です` funciona como «é» e vem no fim da frase. Em português, o verbo fica no meio.",
      title: "`です` no fim da frase",
    },
    words: [
      {
        distractors: ["いいえ", "どうも", "すみません"],
        pronunciation: "rrai",
        romanization: "hai",
        tip: "O som do começo é só um sopro de ar, mais leve que o “rr” de “carro”.",
        translation: "sim",
        word: "はい",
      },
      {
        distractors: ["花", "水", "車"],
        pronunciation: "rron",
        romanization: "hon",
        tip: "Comece com um sopro leve, mais suave que o “rr” de “carro”.",
        translation: "livro",
        word: "本",
      },
    ],
    writing: {
      answers: ["これは本です。", "これはほんです。"],
      keyPoints: ["Termina com 「です」"],
      prompt: "Escreva em japonês: “Isto é um livro.”",
    },
  }),
  writer: {
    learnerLanguage: "pt",
    lessonCanDo: "Dizer o que é um objeto",
    lessonDescription: "Diga o que é cada coisa e responda que sim",
    lessonTitle: "O que é isto?",
    level: "A1",
    targetLanguage: "ja",
    unitCanDos: ["Falar dos objetos ao redor"],
    unitTitle: "Coisas do dia a dia",
  },
};

const polishToJapanese: LanguageLessonCheckInput = {
  lesson: toLesson({
    practice: [
      {
        answer: "ください",
        distractors: ["です", "ます"],
        feedback: "「ください」 kończy prośbę o rzecz, jak „poproszę”.",
        question: null,
        template: "水を[BLANK]",
      },
    ],
    sentence: {
      distractors: ["が", "です"],
      explanation: "Po japońsku najpierw mówisz, o co prosisz, a 「ください」 stoi na końcu.",
      romanization: "Mizu o kudasai",
      sentence: "水をください",
      speakingPrompt: "Poproś o wodę.",
      translation: "Poproszę wodę",
      translationDistractors: ["herbatę", "dziękuję"],
    },
    summary: ["「水をください」 to prośba o wodę."],
    tip: {
      examples: [
        { sentence: "水をください", translation: "Poproszę wodę" },
        { sentence: "お茶をください", translation: "Poproszę herbatę" },
      ],
      text: "Żeby o coś poprosić, powiedz nazwę rzeczy, potem `を` i `ください` na końcu.",
      title: "Prośba z `ください`",
    },
    words: [
      {
        distractors: ["さようなら", "ありがとう", "すみません"],
        pronunciation: "kon-ni-ci-ła",
        romanization: "konnichiwa",
        tip: "Podwójne „n” przytrzymaj chwilę dłużej.",
        translation: "dzień dobry",
        word: "こんにちは",
      },
      {
        distractors: ["お茶", "本", "車"],
        pronunciation: "mi-zu",
        romanization: "mizu",
        tip: null,
        translation: "woda",
        word: "水",
      },
    ],
    writing: {
      answers: ["水をください。", "みずをください。", "お水をください。"],
      keyPoints: ["Kończy się na 「ください」"],
      prompt: "Napisz po japońsku: „Poproszę wodę.”",
    },
  }),
  writer: {
    learnerLanguage: "pl",
    lessonCanDo: "Przywitać się i poprosić o wodę",
    lessonDescription: "Przywitaj się w kawiarni i poproś o wodę",
    lessonTitle: "Pierwsze zamówienie",
    level: "A1",
    targetLanguage: "ja",
    unitCanDos: ["Zamówić coś prostego"],
    unitTitle: "W kawiarni",
  },
};

const englishToGerman: LanguageLessonCheckInput = {
  lesson: toLesson({
    practice: [
      {
        answer: "nicht",
        distractors: ["kein", "nein"],
        feedback: "“Nicht” makes the verb negative; “nein” only answers a question.",
        question: null,
        template: "Ich verstehe das [BLANK].",
      },
    ],
    sentence: {
      distractors: ["nein", "versteht"],
      explanation: "“Nicht” comes after the verb here, and German needs no word like “don't”.",
      sentence: "Ich verstehe nicht",
      speakingPrompt: "Say that you don't understand.",
      translation: "I don't understand",
      translationDistractors: ["you", "not"],
    },
    summary: ["“Ich verstehe nicht” says you don't understand."],
    tip: {
      examples: [
        { sentence: "Ich komme nicht", translation: "I'm not coming" },
        { sentence: "Das ist nicht gut", translation: "That isn't good" },
      ],
      text: "Use `nicht` for “not”. It comes after the verb, and German has no extra word like “don't”.",
      title: "Saying “not” with “nicht”",
    },
    words: [
      {
        distractors: ["nein", "nie", "nur"],
        pronunciation: "NISHT",
        tip: "Start from that “sh,” then spread your lips and let the air hiss like the start of “huge.”",
        translation: "not",
        word: "nicht",
      },
      {
        distractors: ["hallo", "danke", "bitte"],
        pronunciation: "CHEWSS",
        tip: "Keep the vowel short and push your tongue forward, as for the “i” in “bit,” with your lips still rounded.",
        translation: "bye",
        word: "tschüss",
      },
    ],
    writing: {
      answers: ["Ich verstehe nicht.", "Ich verstehe das nicht.", "Das verstehe ich nicht."],
      keyPoints: ["Uses “nicht”"],
      prompt: "Write in German: “I don't understand.”",
    },
  }),
  writer: {
    learnerLanguage: "en",
    lessonCanDo: "Say you don't understand something",
    lessonDescription: "Say you don't understand, and say goodbye",
    lessonTitle: "When you don't understand",
    level: "A1",
    targetLanguage: "de",
    unitCanDos: ["Get by in a first conversation"],
    unitTitle: "First conversations",
  },
};

const englishToRussian: LanguageLessonCheckInput = {
  lesson: toLesson({
    practice: [
      {
        answer: "хорошо",
        distractors: ["хороший", "хорошая"],
        feedback: "“Хорошо” says how things are; “хороший” and “хорошая” describe a noun.",
        question: null,
        template: "Всё [BLANK], спасибо!",
      },
    ],
    sentence: {
      distractors: ["хороший", "плохо"],
      explanation: "Russian leaves out “is” in the present.",
      romanization: "Vsyo khorosho, spasibo",
      sentence: "Всё хорошо, спасибо",
      speakingPrompt: "Say that everything is good, and say thank you.",
      translation: "Everything is good, thank you",
      translationDistractors: ["nothing", "bad"],
    },
    summary: ["“Всё хорошо, спасибо” says that everything is good, with thanks."],
    tip: {
      examples: [
        { sentence: "Всё хорошо", translation: "Everything is good" },
        { sentence: "Всё готово", translation: "Everything is ready" },
      ],
      text: "Russian has no word for “is” in sentences like these: say `всё` and then how it is.",
      title: "No “is” in the present",
    },
    words: [
      {
        distractors: ["плохо", "быстро", "готово"],
        pronunciation: "khuh-rah-SHOH",
        romanization: "khorosho",
        tip: "Make the “kh” by letting air rub at the back of your mouth, without stopping it like a k.",
        translation: "good",
        word: "хорошо",
      },
      {
        distractors: ["пожалуйста", "привет", "извините"],
        pronunciation: "spah-SEE-buh",
        romanization: "spasibo",
        tip: null,
        translation: "thank you",
        word: "спасибо",
      },
    ],
    writing: {
      answers: [
        "Всё хорошо, спасибо.",
        "Все хорошо, спасибо.",
        "Спасибо, всё хорошо.",
        "Спасибо, все хорошо.",
      ],
      keyPoints: ["Uses “хорошо”"],
      prompt: "Write in Russian: “Everything is good, thank you.”",
    },
  }),
  writer: {
    learnerLanguage: "en",
    lessonCanDo: "Say that things are going well",
    lessonDescription: "Answer that everything is good and say thank you",
    lessonTitle: "Everything is good",
    level: "A1",
    targetLanguage: "ru",
    unitCanDos: ["Greet people and ask how they are"],
    unitTitle: "Greetings",
  },
};

const japaneseToEnglish: LanguageLessonCheckInput = {
  lesson: toLesson({
    practice: [
      {
        answer: "is",
        distractors: ["are", "am"],
        feedback: "“this seat” は一つの席なので “is” を使います。",
        question: null,
        template: "This seat [BLANK] free.",
      },
    ],
    sentence: {
      distractors: ["are", "these"],
      explanation: "英語では「この席」と「空いている」の間に “is” が必要です。",
      sentence: "This seat is free",
      speakingPrompt: "この席が空いていることを伝えましょう。",
      translation: "この席は空いています",
      translationDistractors: ["あの", "いません"],
    },
    summary: ["“This seat is free” で、この席が空いていると言えます。"],
    tip: {
      examples: [
        { sentence: "This room is free", translation: "この部屋は空いています" },
        { sentence: "This table is free", translation: "このテーブルは空いています" },
      ],
      text: "`this` の後に物の名前を一つ置き、`is` と状態を続けます。日本語と違い、`is` は省けません。",
      title: "`this … is …` で状態を言う",
    },
    words: [
      {
        distractors: ["this room", "this table", "this door"],
        pronunciation: "ディス スィート",
        tip: "“this” の “th” は、舌先を上の前歯に軽く当てたまま声を出します。",
        translation: "この席",
        word: "this seat",
      },
      {
        distractors: ["busy", "dirty", "broken"],
        pronunciation: "フリー",
        tip: "“f” は上の前歯を下唇に軽く当てて息を出し、“r” は舌先をどこにも付けずに発音します。",
        translation: "空いている",
        word: "free",
      },
    ],
    writing: {
      answers: ["This seat is free.", "This seat's free."],
      keyPoints: ["“is” を使う"],
      prompt: "英語で書きましょう：「この席は空いています。」",
    },
  }),
  writer: {
    learnerLanguage: "ja",
    lessonCanDo: "席が空いているかどうかを伝える",
    lessonDescription: "電車やカフェで、席が空いていると伝えます",
    lessonTitle: "空いている席",
    level: "A1",
    targetLanguage: "en",
    unitCanDos: ["お店や電車で短いやり取りをする"],
    unitTitle: "外出先での会話",
  },
};

/**
 * Every guide here is the closest its reader's spelling gets to the word, most of them for readers
 * the prompts hold no rules for. The slips plant what those readers would say wrong.
 */
export const RESPELLING_LESSONS = {
  englishToGerman,
  englishToRussian,
  frenchToEnglish,
  germanToEnglish,
  japaneseToEnglish,
  polishToJapanese,
  portugueseToEnglish,
  portugueseToJapanese,
  spanishToEnglish,
  turkishToEnglish,
};
