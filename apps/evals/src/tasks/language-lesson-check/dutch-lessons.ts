import { type LanguageLessonCheckInput } from "./test-cases";

const UNIT = {
  learnerLanguage: "en",
  level: "A1–A2",
  targetLanguage: "nl",
  unitCanDos: [
    "Greet someone and exchange names",
    "Ask and say where someone is from",
    "Ask someone to repeat and say goodbye",
  ],
  unitTitle: "Meeting someone",
};

const askingToRepeat: LanguageLessonCheckInput = {
  lesson: {
    conversation: {
      partner: "Someone you've just met",
      turns: [
        {
          cue: "Politely ask the person to repeat that.",
          reply: {
            distractors: ["kun", "herhaalt", "bent"],
            explanation:
              "In this question, “kunt” comes before the polite “u.” “Dat herhalen” means “repeat that.”",
            romanization: null,
            sentence: "Kunt u dat herhalen?",
            translation: "Can you repeat that?",
          },
          them: {
            romanization: null,
            text: "Goedemorgen, ik heet Marieke",
            translation: "Good morning, my name is Marieke",
          },
        },
        {
          cue: "Thank the person politely.",
          reply: {
            distractors: ["jij", "niet"],
            explanation: "“Dank u” is a polite way to thank someone.",
            romanization: null,
            sentence: "Dank u",
            translation: "Thank you",
          },
          them: {
            romanization: null,
            text: "Natuurlijk, ik heet Marieke",
            translation: "Of course, my name is Marieke",
          },
        },
      ],
    },
    description:
      "Kun je dat herhalen? helps you ask for a repeat, with kun before je in the question.",
    patternTable: null,
    practice: [
      {
        answer: "Kunt",
        distractors: ["Bent", "Zijn", "Hebt"],
        feedback: "Use “kunt” before “u” to ask whether someone can repeat their name.",
        question: "Complete the polite question.",
        template: "[BLANK] u uw naam herhalen?",
      },
      {
        answer: "herhalen",
        distractors: ["herhaalt", "herhaal", "herhaalde"],
        feedback: "After “kunt u dat,” use the whole verb “herhalen.”",
        question: null,
        template: "Kunt u dat [BLANK]?",
      },
    ],
    sentences: [
      {
        distractors: ["kun", "herhaalt", "bent"],
        explanation:
          "In this question, “kunt” comes before the polite “u.” “Dat herhalen” means “repeat that.”",
        romanization: null,
        sentence: "Kunt u dat herhalen?",
        speakingPrompt: "Politely ask someone to repeat what they said",
        translation: "Can you repeat that?",
        translationDistractors: ["we", "understand", "forgot"],
      },
      {
        distractors: ["zegt", "zei", "zijn"],
        explanation: "“Nog eens” means “once more” and comes before “zeggen,” meaning “say.”",
        romanization: null,
        sentence: "Kunt u dat nog eens zeggen?",
        speakingPrompt: "Politely ask someone to say that once more",
        translation: "Can you say that once more?",
        translationDistractors: ["never", "write", "yesterday"],
      },
      {
        distractors: ["spreekt", "gesproken", "ben"],
        explanation: "“Langzamer” means “more slowly” and comes before “spreken,” meaning “speak.”",
        romanization: null,
        sentence: "Kunt u langzamer spreken?",
        speakingPrompt: null,
        translation: "Can you speak more slowly?",
        translationDistractors: ["faster", "read", "they"],
      },
      {
        distractors: ["zullen", "herhaalt", "bent"],
        explanation:
          "After “zal,” meaning “will,” Dutch uses the whole verb “herhalen.” “Het” means “it” here.",
        romanization: null,
        sentence: "Ik zal het herhalen",
        speakingPrompt: null,
        translation: "I'll repeat it",
        translationDistractors: ["you", "forgot", "ask"],
      },
    ],
    summary: [
      "“Kunt u dat herhalen?” means “Can you repeat that?”",
      "“Kunt u dat nog eens zeggen?” means “Can you say that once more?”",
      "“Kunt u langzamer spreken?” asks someone to speak more slowly.",
    ],
    tip: {
      steps: [
        {
          marks: ["Kunt u"],
          mistake: null,
          romanization: null,
          sentence: "Kunt u langzamer spreken?",
          text: "Put “kunt” before “u” in a question",
          translation: "Can you speak more slowly?",
        },
        {
          marks: ["dat herhalen"],
          mistake: null,
          romanization: null,
          sentence: "Kunt u dat herhalen?",
          text: "Follow “dat” with the whole verb",
          translation: "Can you repeat that?",
        },
      ],
      title: "Politely ask someone to repeat",
    },
    words: [
      {
        distractors: ["moet u", "wilt u", "mag u"],
        note: "This is the polite form used when addressing someone as “u.”",
        pronunciation: "KUNT OO",
        romanization: null,
        tip: "For both vowels, round your lips: start with the vowel in “kit” for “kunt” and with “ee” for “u.”",
        translation: "can you",
        word: "kunt u",
      },
      {
        distractors: ["dit", "iets", "alles"],
        note: null,
        pronunciation: "DAHT",
        romanization: null,
        tip: "Start with a “d” sound and end with a short, crisp “t,” just as it is spelled. Keep the vowel short.",
        translation: "that",
        word: "dat",
      },
      {
        distractors: ["vergeten", "antwoorden", "begrijpen"],
        note: null,
        pronunciation: "hehr-HAH-luh",
        romanization: null,
        tip: "Stress the middle syllable, and keep the last vowel short and unstressed.",
        translation: "to repeat",
        word: "herhalen",
      },
      {
        distractors: ["meteen", "nooit", "straks"],
        note: null,
        pronunciation: "NAWKH AYNSS",
        romanization: null,
        tip: "For the sound written “g,” let air scrape through the back of your mouth, as in Scottish “loch.”",
        translation: "once more",
        word: "nog eens",
      },
    ],
    writing: {
      answers: ["Kunt u dat herhalen?", "Kunt u dat nog eens zeggen?"],
      keyPoints: ["Address the person politely with “u.”", "Ask them to repeat what they said."],
      prompt: "Write a polite message asking: “Can you repeat that?”",
    },
  },
  writer: {
    ...UNIT,
    lessonCanDo: "Ask someone to repeat what they said",
    lessonDescription:
      "Kun je dat herhalen? helps you ask for a repeat, with kun before je in the question.",
    lessonTitle: "Asking someone to repeat",
  },
};

const sayingOrigin: LanguageLessonCheckInput = {
  lesson: {
    conversation: {
      partner: "Someone you just met",
      turns: [
        {
          cue: "Ask politely where Sam is from, using a complete question.",
          reply: {
            distractors: ["komen", "jij", "uit"],
            explanation:
              "Dutch puts “vandaan” at the end of this question; “u” is the polite word for “you.”",
            romanization: null,
            sentence: "Waar komt u vandaan?",
            translation: "Where are you from?",
          },
          them: {
            romanization: null,
            text: "Goedemiddag, ik ben Sam",
            translation: "Good afternoon, I’m Sam",
          },
        },
        {
          cue: "Thank Sam politely.",
          reply: {
            distractors: ["jij", "goed"],
            explanation: "“Dank u wel” is a polite way to thank someone.",
            romanization: null,
            sentence: "Dank u wel",
            translation: "Thank you very much",
          },
          them: { romanization: null, text: "Ik kom uit België", translation: "I’m from Belgium" },
        },
      ],
    },
    description: "Waar kom je vandaan? and ik kom uit help you exchange where you are from.",
    patternTable: null,
    practice: [
      {
        answer: "uit",
        distractors: ["naar", "in", "met"],
        feedback: "Use “uit” before the country to say where you are from.",
        question: "Choose the word that completes the answer.",
        template: "Ik kom [BLANK] België vandaan",
      },
    ],
    sentences: [
      {
        distractors: ["komen", "jij", "uit"],
        explanation:
          "Dutch puts “vandaan” at the end of this question; “u” is the polite word for “you.”",
        romanization: null,
        sentence: "Waar komt u vandaan?",
        speakingPrompt: "Ask politely where someone is from.",
        translation: "Where are you from?",
        translationDistractors: ["live", "name", "work"],
      },
      {
        distractors: ["komt", "zijn", "u"],
        explanation: "Dutch uses “ik kom uit,” literally “I come from,” to say where you are from.",
        romanization: null,
        sentence: "Ik kom uit Nederland",
        speakingPrompt: "Say you’re from the Netherlands.",
        translation: "I’m from the Netherlands",
        translationDistractors: ["you", "live", "Belgium"],
      },
      {
        distractors: ["komen", "ik", "waar"],
        explanation: "For this yes-or-no question, “komt” comes before the polite “u.”",
        romanization: null,
        sentence: "Komt u uit België?",
        speakingPrompt: null,
        translation: "Are you from Belgium?",
        translationDistractors: ["where", "Netherlands", "live"],
      },
    ],
    summary: [
      "“Waar komt u vandaan?” asks someone politely where they are from.",
      "“Ik kom uit Nederland” means “I’m from the Netherlands.”",
      "“Komt u uit België?” asks politely whether someone is from Belgium.",
    ],
    tip: {
      steps: [
        {
          marks: ["Waar", "vandaan"],
          mistake: null,
          romanization: null,
          sentence: "Waar komt u vandaan?",
          text: "Ask with “waar” and “vandaan”",
          translation: "Where are you from?",
        },
        {
          marks: ["uit"],
          mistake: null,
          romanization: null,
          sentence: "Ik kom uit Nederland",
          text: "In an answer, put “uit” before a place",
          translation: "I’m from the Netherlands",
        },
      ],
      title: "Ask and say where someone is from",
    },
    words: [
      {
        distractors: ["waar woont u?", "hoe heet u?", "waar werkt u?"],
        note: "Use “u” when addressing someone politely.",
        pronunciation: "WAHR KOMT uu vahn-DAHN",
        romanization: null,
        tip: "For “u,” say “oo” with your tongue forward as if saying “ee,” keeping your lips rounded.",
        translation: "where are you from?",
        word: "waar komt u vandaan?",
      },
      {
        distractors: ["ik woon in", "ik ga naar", "ik werk in"],
        note: null,
        pronunciation: "IK KOM owt",
        romanization: null,
        tip: "For “uit,” start with your lips rounded and glide toward “ee,” keeping your lips rounded.",
        translation: "I’m from",
        word: "ik kom uit",
      },
      {
        distractors: ["Duitsland", "Frankrijk", "Spanje"],
        note: "“Nederland” means the Netherlands; Holland is only part of the country.",
        pronunciation: "NAY-der-lahnt",
        romanization: null,
        tip: "Keep the first vowel steady instead of gliding as in English “day.”",
        translation: "the Netherlands",
        word: "Nederland",
      },
      {
        distractors: ["Duitsland", "Frankrijk", "Spanje"],
        note: null,
        pronunciation: "BEL-khee-yuh",
        romanization: null,
        tip: "For the “kh” sound, let air rasp at the back of your mouth instead of stopping it as for “k.”",
        translation: "Belgium",
        word: "België",
      },
    ],
    writing: {
      answers: ["Waar komt u vandaan?"],
      keyPoints: [
        "Use the polite “u.”",
        "Use “waar” and “vandaan” to ask where the person is from.",
      ],
      prompt: "Write a message asking someone politely: “Where are you from?”",
    },
  },
  writer: {
    ...UNIT,
    lessonCanDo: "Ask and say where someone is from",
    lessonDescription: "Waar kom je vandaan? and ik kom uit help you exchange where you are from.",
    lessonTitle: "Talking about where you're from",
  },
};

export const DUTCH_LESSONS = { askingToRepeat, sayingOrigin };
