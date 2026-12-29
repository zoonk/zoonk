import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { type LanguageLessonPlace } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { type StepKind } from "@zoonk/db";
import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { type MultipleChoiceStepContent } from "../../steps/contract/language-exercises";
import { safeParseStepContent } from "../../steps/contract/step-contract";
import { grammarTipText, isSameText, toStoredGrammarTip } from "./grammar-tip";
import { buildLessonChats } from "./language-lesson-activities";
import { type ChatName, type LessonScreen, orderLessonScreens } from "./lesson-order";

export type LanguageStepToSave = {
  kind: StepKind;
  content: object;
  wordId: string | null;
  sentenceId: string | null;
};

type LanguageLessonStepsInput = {
  content: LanguageLessonContent;
  place: LanguageLessonPlace;
  /** How a phrase the lesson shows is read, for a choice whose options carry their own reading. */
  romanizationOf?: (text: string) => string | null;
  sentenceIds: readonly string[];
  wordIds: readonly string[];
};

function step(kind: StepKind, content: object, ids: Partial<LanguageStepToSave> = {}) {
  return { content, kind, sentenceId: ids.sentenceId ?? null, wordId: ids.wordId ?? null };
}

/** What a spoken screen copies from its sentence, so it reads and grades without a join. */
export function copySpokenSentence(sentence: {
  romanization?: string | null;
  sentence: string;
  translation: string;
}) {
  return {
    targetText: sentence.sentence,
    ...(isSameText(sentence.sentence, sentence.translation)
      ? {}
      : { translation: sentence.translation }),
    ...(sentence.romanization ? { romanization: sentence.romanization } : {}),
  };
}

function getTipStep({ content: { tip: written }, place }: LanguageLessonStepsInput) {
  if (!written) {
    return [];
  }

  const tip = toStoredGrammarTip({ language: place.targetLanguage, tip: written });
  return [step("explanation", { text: grammarTipText(tip), tip, title: written.title })];
}

/** Said from memory, a line is asked for by its meaning; in the learner's own language, by a prompt. */
function toSpokenContent({
  inView,
  language,
  sentence,
}: {
  inView: boolean;
  language: string;
  sentence: LanguageLessonContent["sentences"][number];
}) {
  return {
    inView,
    language,
    prompt: sentence.speakingPrompt ?? sentence.translation,
    ...copySpokenSentence(sentence),
  };
}

/** The text's own row: its clip is the whole text read out. */
function toPassageSentence({
  passage,
}: LanguageLessonContent): LanguageLessonContent["sentences"][number][] {
  return passage
    ? [
        {
          distractors: [],
          explanation: passage.feedback,
          romanization: null,
          sentence: passage.text,
          speakingPrompt: null,
          translation: passage.translation,
          translationDistractors: [],
        },
      ]
    : [];
}

function toChoices({
  answer,
  distractors,
  feedback,
  romanizationOf = () => null,
}: {
  answer: string;
  distractors: readonly string[];
  feedback: string;
  romanizationOf?: (text: string) => string | null;
}): MultipleChoiceStepContent["options"] {
  return [answer, ...distractors].map((text, index) => {
    const romanization = romanizationOf(text);

    return {
      feedback,
      id: String(index),
      isCorrect: index === 0,
      ...(romanization ? { romanization } : {}),
      text,
    };
  });
}

function getPassageStep(passage: LanguageLessonContent["passage"], sentenceId: string | null) {
  return passage
    ? [
        step(
          "multipleChoice",
          { context: passage.text, options: toChoices(passage), question: passage.question },
          { sentenceId },
        ),
      ]
    : [];
}

function getMomentStep({
  item,
  romanizationOf,
}: {
  item?: NonNullable<LanguageLessonContent["moments"]>[number];
  romanizationOf?: (text: string) => string | null;
}) {
  return item && item.distractors.length > 0
    ? [
        step("multipleChoice", {
          options: toChoices({ ...item, romanizationOf }),
          question: item.moment,
        }),
      ]
    : [];
}

type WrittenTask = Pick<
  NonNullable<LanguageLessonContent["writing"]>,
  "answers" | "keyPoints" | "prompt" | "romanization"
>;

/** A right answer may be typed in the language's romanization; the script's own is what it's shown. */
function getTypedStep(task: WrittenTask | null | undefined) {
  const [sampleAnswer] = task?.answers ?? [];

  if (!task || !sampleAnswer) {
    return [];
  }

  return [
    step("typedAnswer", {
      acceptedAnswers: [...task.answers, ...(task.romanization ? [task.romanization] : [])],
      basis: null,
      keyPoints: task.keyPoints,
      question: task.prompt,
      sampleAnswer,
    }),
  ];
}

/** The sentence's reading, with the blank's own cut out of it by the screen. */
function getBlankRomanizations({
  item: { answer, romanization, template },
  romanizationOf,
}: {
  item: LanguageLessonContent["practice"][number];
  romanizationOf?: (text: string) => string | null;
}) {
  const read = romanizationOf?.(answer);

  return romanization && read
    ? { romanizations: { [answer]: read, [template.replace("[BLANK]", answer)]: romanization } }
    : {};
}

function getBlankStep({
  item,
  romanizationOf,
}: {
  item?: LanguageLessonContent["practice"][number];
  romanizationOf?: (text: string) => string | null;
}) {
  return item
    ? [
        step("fillBlank", {
          answers: [item.answer],
          distractors: item.distractors,
          feedback: item.feedback,
          ...getBlankRomanizations({ item, romanizationOf }),
          template: item.template,
          ...(item.question ? { question: item.question } : {}),
        }),
      ]
    : [];
}

/** Every line the lesson shows, once each: its sentences, its replies and the text it reads. */
export function listLessonSentences({
  content,
  targetLanguage,
}: {
  content: LanguageLessonContent;
  targetLanguage: string;
}): LanguageLessonContent["sentences"] {
  const replies = Object.values(buildLessonChats({ content, targetLanguage })).flatMap(
    (chat) => chat.content?.map(({ sentence }) => sentence) ?? [],
  );

  return uniqueBy(
    [...content.sentences, ...replies, ...toPassageSentence(content)],
    ({ sentence }) => normalizeDistractorKey(sentence),
  );
}

/** The lesson's screens, in the order the learner needs them. */
export function buildLanguageLessonSteps(input: LanguageLessonStepsInput): LanguageStepToSave[] {
  const { content, place, romanizationOf, sentenceIds, wordIds } = input;
  const { targetLanguage } = place;
  const sentences = listLessonSentences({ content, targetLanguage });
  const built = buildLessonChats({ content, targetLanguage });

  const idOf = (text: string) => {
    const index = sentences.findIndex((row) => isSameText(row.sentence, text));
    return { sentenceId: sentenceIds[index] ?? null };
  };

  const linesOf = (chat: ChatName) => built[chat].content?.map(({ sentence }) => sentence);

  const chats = {
    answer: linesOf("answer"),
    conversation: linesOf("conversation"),
    secondConversation: linesOf("secondConversation"),
  };

  function toSteps(screen: LessonScreen): LanguageStepToSave[] {
    switch (screen.kind) {
      case "card":
        return [step("vocabulary", {}, { wordId: wordIds[screen.index] ?? null })];
      case "build":
        return [step("reading", {}, idOf(screen.line.sentence))];
      case "hear":
        return [step("listening", {}, idOf(screen.line.sentence))];
      case "reply": {
        const turn = built[screen.chat].content?.[screen.turn];
        return turn ? [step("reply", turn.content, idOf(screen.line.sentence))] : [];
      }
      case "say": {
        const { inView, line: sentence } = screen;

        return [
          step(
            "spokenAnswer",
            toSpokenContent({ inView, language: targetLanguage, sentence }),
            idOf(sentence.sentence),
          ),
        ];
      }
      case "text":
        return getPassageStep(content.passage, idOf(content.passage?.text ?? "").sentenceId);
      case "tip":
        return getTipStep(input);
      case "moment":
        return getMomentStep({ item: content.moments?.[screen.index], romanizationOf });
      case "blank":
        return getBlankStep({ item: content.practice[screen.index], romanizationOf });
      case "rewrite":
        return getTypedStep(content.rewrites?.[screen.index]);
      case "write":
        return getTypedStep(content.writing);
      default:
        return [];
    }
  }

  return orderLessonScreens({ chats, content, place }).flatMap((screen) =>
    toSteps(screen).flatMap((candidate) => {
      const parsed = safeParseStepContent(candidate.kind, candidate.content);
      return parsed.success ? [{ ...candidate, content: parsed.data }] : [];
    }),
  );
}
