import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";

type Conversation = NonNullable<LanguageLessonContent["conversation"]>;
type PatternTable = NonNullable<LanguageLessonContent["patternTable"]>;

export function languageConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    partner: "Proprietário",
    turns: [
      {
        cue: "Pergunte o valor do aluguel.",
        reply: {
          distractors: ["many", "are"],
          explanation: "Use 'how much' para perguntar um preço.",
          romanization: null,
          sentence: "How much is the rent?",
          translation: "Quanto é o aluguel?",
        },
        them: {
          romanization: null,
          text: "Any questions about the apartment?",
          translation: "Alguma pergunta sobre o apartamento?",
        },
      },
      {
        cue: "Diga que vai ficar com o apartamento.",
        reply: {
          distractors: ["took", "them"],
          explanation: "Use 'I’ll' para uma decisão tomada agora.",
          romanization: null,
          sentence: "I'll take it.",
          translation: "Vou ficar com ele.",
        },
        them: {
          romanization: null,
          text: "Nine hundred, including utilities.",
          translation: "Novecentos, com as contas incluídas.",
        },
      },
    ],
    ...overrides,
  };
}

export function languagePatternTable(overrides: Partial<PatternTable> = {}): PatternTable {
  return {
    choices: ["s", "es", "ies"],
    explanation: "'Bill' segue 'rent': só se acrescenta -s no plural.",
    modelMeaning: "o aluguel",
    modelWord: "rent",
    newMeaning: "a conta",
    newWord: "bill",
    prompt: "Use o padrão de 'rent' para completar 'bill'.",
    rows: [
      { answer: "bill", blank: false, label: "one", labelMeaning: "um", model: "rent" },
      { answer: "bills", blank: true, label: "two", labelMeaning: "dois", model: "rents" },
    ],
    ...overrides,
  };
}

export function languageLessonDraft(
  overrides: Partial<LanguageLessonContent> = {},
): LanguageLessonContent {
  return {
    conversation: null,
    description: "Pergunte o valor do aluguel e da caução antes de visitar",
    patternTable: null,
    practice: [
      {
        answer: "is",
        distractors: ["are", "be"],
        feedback: "'Rent' é singular, então usamos 'is'.",
        question: "Complete a pergunta.",
        template: "How much [BLANK] the rent?",
      },
    ],
    sentences: [
      {
        distractors: ["are", "many"],
        explanation: "Em inglês, 'how much' vem antes do verbo, como 'quanto' em português.",
        romanization: null,
        sentence: "How much is the rent?",
        speakingPrompt: "Pergunte quanto é o aluguel.",
        translation: "Quanto é o aluguel?",
        translationDistractors: ["renda", "custa"],
      },
      {
        distractors: ["pay", "cost"],
        explanation: "'Deposit' é o valor que você deixa como garantia.",
        romanization: null,
        sentence: "Is there a deposit?",
        speakingPrompt: null,
        translation: "Tem caução?",
        translationDistractors: ["aluguel", "conta"],
      },
      {
        distractors: ["is", "includes"],
        explanation: "'Utilities' são as contas da casa, como luz e água.",
        romanization: null,
        sentence: "Utilities are included",
        speakingPrompt: "Diga que as contas estão incluídas.",
        translation: "As contas estão incluídas",
        translationDistractors: ["aluguel", "não"],
      },
    ],
    summary: ["'How much is the rent?' pergunta o valor do aluguel.", "'Deposit' é a caução."],
    tip: {
      steps: [
        {
          marks: ["How much is"],
          mistake: null,
          romanization: null,
          sentence: "How much is the rent?",
          text: "Para uma coisa, use `how much is`.",
          translation: "Quanto é o aluguel?",
        },
        {
          marks: ["How much are"],
          mistake: "How much is the utilities?",
          romanization: null,
          sentence: "How much are the utilities?",
          text: "Para várias, use `how much are`.",
          translation: "Quanto são as contas?",
        },
      ],
      title: "Perguntar preços com how much",
    },
    words: [
      {
        distractors: ["income", "salary", "the rent"],
        note: "Em português, 'renda' é o que você ganha; 'rent' é o aluguel.",
        pronunciation: "RÉNT",
        romanization: null,
        tip: "O 'r' do inglês não é o 'r' de 'rato': curve a língua para trás sem encostar no céu da boca.",
        translation: "o aluguel",
        word: "the rent",
      },
      {
        distractors: ["the receipt", "the fee", "the bill"],
        note: null,
        pronunciation: "di-PÓ-zit",
        romanization: null,
        tip: null,
        translation: "a caução",
        word: "the deposit",
      },
      {
        distractors: ["the bills", "the services", "the taxes"],
        note: null,
        pronunciation: "iu-TI-li-tiz",
        romanization: null,
        tip: null,
        translation: "as contas da casa",
        word: "the utilities",
      },
    ],
    writing: {
      answers: ["How much is the rent?", "What's the rent?"],
      keyPoints: ["Usa 'how much is' para perguntar o valor"],
      prompt: "Escreva em inglês: Quanto é o aluguel?",
    },
    ...overrides,
  };
}

export function sameLanguageLessonDraft(
  overrides: Partial<LanguageLessonContent> = {},
): LanguageLessonContent {
  return languageLessonDraft({
    description: "Say what plants need to grow",
    practice: [
      {
        answer: "need",
        distractors: ["needs", "needing"],
        feedback: "Use 'need' after a plural subject like 'plants'.",
        question: null,
        template: "Plants [BLANK] water to grow",
      },
    ],
    sentences: [
      {
        distractors: ["needs", "feed"],
        explanation: "The subject 'plants' is plural, so the verb has no -s.",
        romanization: null,
        sentence: "Plants need water to grow",
        speakingPrompt: "Read the fact about plants aloud.",
        translation: "Plants need water to grow",
        translationDistractors: ["needs", "feed"],
      },
      {
        distractors: ["does", "needs"],
        explanation: "A yes-or-no question starts with 'do' before a plural subject.",
        romanization: null,
        sentence: "Do plants need light?",
        speakingPrompt: null,
        translation: "Do plants need light?",
        translationDistractors: ["does", "needs"],
      },
      {
        distractors: ["grows", "glow"],
        explanation: "'Grow' takes no -s after 'plants'.",
        romanization: null,
        sentence: "Plants grow in many places",
        speakingPrompt: null,
        translation: "Plants grow in many places",
        translationDistractors: ["grows", "glow"],
      },
    ],
    summary: [
      "'Plants need water' states what plants require.",
      "'Do plants grow?' asks a question.",
    ],
    tip: {
      steps: [
        {
          marks: ["need"],
          mistake: null,
          romanization: null,
          sentence: "Plants need water",
          text: "After a plural subject like `plants`, the verb has no -s.",
          translation: "Plants need water",
        },
        {
          marks: ["need"],
          mistake: "Do plants needs light?",
          romanization: null,
          sentence: "Do plants need light?",
          text: "In a question, the verb has no -s either.",
          translation: "Do plants need light?",
        },
      ],
      title: "Verbs after plural subjects",
    },
    words: [
      {
        distractors: ["feed", "read", "have"],
        note: null,
        pronunciation: "NEED",
        romanization: null,
        tip: null,
        translation: "need",
        word: "need",
      },
      {
        distractors: ["weather", "air", "soil"],
        note: null,
        pronunciation: "WAW-ter",
        romanization: null,
        tip: null,
        translation: "the clear liquid that falls as rain",
        word: "water",
      },
      {
        distractors: ["go", "glow", "shrink"],
        note: null,
        pronunciation: "GROH",
        romanization: null,
        tip: null,
        translation: "to get bigger over time",
        word: "grow",
      },
    ],
    writing: {
      answers: ["Plants need light to grow."],
      keyPoints: ["Uses 'need' after 'plants'"],
      prompt: "Write one sentence saying that plants require light so they can get bigger.",
    },
    ...overrides,
  });
}

/** A draft no other lesson shares a word or a sentence with. */
export function uniqueDraft(key: string = crypto.randomUUID()): LanguageLessonContent {
  const draft = languageLessonDraft();
  const suffix = (text: string) => `${text} ${key}`;

  return {
    ...draft,
    sentences: draft.sentences.map((sentence) => ({
      ...sentence,
      sentence: suffix(sentence.sentence),
    })),
    words: draft.words.map((word) => ({
      ...word,
      distractors: word.distractors.map(suffix),
      word: suffix(word.word),
    })),
  };
}
