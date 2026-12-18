import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
} from "@zoonk/ai/tasks/language/language-lesson";
import { writesNumberInDigits } from "@zoonk/ai/tasks/language/language-lesson-rules";
import { findLessonTextProblems } from "@zoonk/ai/tasks/language/learner-text";
import { normalizeDistractorKey } from "@zoonk/utils/distractors";
import { getArrangeBankWords } from "../../../player/contracts/arrange-bank-words";
import { type ActivityStepContent } from "../../activities/activity-templates";
import { validateActivity } from "../../activities/validate-activity";
import { type StepContentByKind } from "../../steps/contract/step-contract";
import { isSameText } from "./grammar-tip";
import { listActivityScriptProblems } from "./lesson-script";

type PatternTable = NonNullable<LanguageLessonActivities["patternTable"]>;
type Conversation = NonNullable<LanguageLessonActivities["conversation"]>;
type Sentence = LanguageLessonContent["sentences"][number];
type Line = StepContentByKind["reply"]["thread"][number];
type Reply = { content: StepContentByKind["reply"]; sentence: Sentence };
const MIN_TURNS = 2;
const MAX_TURNS = 3;
const MIN_WORDS = 2;
const MAX_WORDS = 6;
const MIN_DISTRACTORS = 2;

/** A rejected activity leaves its lesson without it; its issues say why. */
type BuiltActivity = { content: ActivityStepContent | null; issues: string[] };

/** A meaning the learner doesn't need (one who reads the app in the language they learn) is left out. */
function meaning(key: string, text: string | null) {
  return text ? { [key]: text } : {};
}

function toPatternTableContent(table: PatternTable) {
  return {
    check: { explanation: table.explanation, kind: "interaction" },
    fields: {
      choices: table.choices,
      ...meaning("modelMeaning", table.modelMeaning),
      modelWord: table.modelWord,
      ...meaning("newMeaning", table.newMeaning),
      newWord: table.newWord,
      rows: table.rows.map((row) => ({
        answer: row.answer,
        blank: row.blank,
        label: row.label,
        ...meaning("labelMeaning", row.labelMeaning),
        model: row.model,
      })),
    },
    prompt: table.prompt,
    template: "patternTable",
  };
}

export function conversationLine({
  speaker,
  text,
  translation,
  romanization,
}: Omit<Line, "romanization" | "translation"> & {
  romanization: string | null;
  translation: string;
}): Line {
  return {
    ...(romanization && { romanization }),
    speaker,
    text,
    ...(!isSameText(text, translation) && { translation }),
  };
}

function resolveConversation(
  conversation: Conversation | null,
  sentences: readonly Sentence[] = [],
) {
  return (
    conversation && {
      partner: conversation.partner,
      turns: conversation.turns.map(({ cue, reply, them }) => {
        const taught = sentences.find((row) => isSameText(row.sentence, reply.sentence));

        return {
          cue,
          reply: taught ?? { ...reply, speakingPrompt: null, translationDistractors: [] },
          reused: Boolean(taught),
          them,
        };
      }),
    }
  );
}

function buildConversation({
  conversation,
  issues,
  language,
}: {
  conversation: ReturnType<typeof resolveConversation>;
  issues: string[];
  language: string;
}): { content: Reply[] | null; issues: string[] } {
  if (!conversation || issues.length > 0) {
    return { content: null, issues };
  }

  if (conversation.turns.length < MIN_TURNS || conversation.turns.length > MAX_TURNS) {
    return { content: null, issues: ["A conversation needs two or three turns."] };
  }

  const thread: Line[] = [];
  const replies: Reply[] = [];

  for (const { cue, reply: sentence, reused, them } of conversation.turns) {
    const text = sentence.sentence;

    const { correctWords, distractors } = getArrangeBankWords({
      kind: "reply",
      language,
      sentence,
    });

    thread.push(conversationLine({ ...them, speaker: "them" }));

    if (
      ![
        conversation.partner,
        cue,
        them.text,
        them.translation,
        sentence.translation,
        sentence.explanation,
      ].every(Boolean)
    ) {
      issues.push("A conversation line, cue, meaning or explanation is empty.");
    }

    if (
      [them.text, them.translation, text, sentence.translation, ...distractors].some((word) =>
        writesNumberInDigits(word),
      )
    ) {
      issues.push("Spell out numbers in the conversation.");
    }

    if (/\[[^\]]+\]/u.test(text)) {
      issues.push("A reply must be ready to send, without placeholders.");
    }

    if (
      correctWords.length < MIN_WORDS ||
      correctWords.length > MAX_WORDS ||
      distractors.length < MIN_DISTRACTORS
    ) {
      issues.push("A reply needs two to six words and at least two different extra tiles.");
    }

    if (
      thread.some((prior) => isSameText(prior.text, text)) ||
      normalizeDistractorKey(cue).includes(normalizeDistractorKey(text))
    ) {
      issues.push("The thread or cue gives away the reply.");
    }

    replies.push({
      content: { cue, partner: conversation.partner, thread: [...thread] },
      sentence: reused ? sentence : { ...sentence, distractors },
    });

    thread.push(conversationLine({ ...sentence, speaker: "you", text }));
  }

  return { content: issues.length > 0 ? null : replies, issues };
}

function build(content: object | null, issues: string[]): BuiltActivity {
  if (!content) {
    return { content: null, issues: [] };
  }

  if (issues.length > 0) {
    return { content: null, issues };
  }

  const validated = validateActivity(content);

  return validated.ok
    ? { content: validated.content, issues: [] }
    : {
        content: null,
        issues: validated.issues.map((issue) =>
          issue.path ? `${issue.path}: ${issue.message}` : issue.message,
        ),
      };
}

/** The lesson's pattern table and conversation as activity screens, each null when absent or rejected. */
export function buildLanguageActivities({
  content,
  targetLanguage,
}: {
  content: LanguageLessonActivities & Partial<Pick<LanguageLessonContent, "sentences">>;
  targetLanguage: string;
}) {
  const conversation = resolveConversation(content.conversation, content.sentences);

  const activities = { conversation, patternTable: content.patternTable };
  const script = listActivityScriptProblems({ activities, targetLanguage });

  const issues = (template: "conversation" | "patternTable") => [
    ...findLessonTextProblems(activities[template]),
    ...script.flatMap((found) => (found.template === template ? [found.problem] : [])),
  ];

  return {
    conversation: buildConversation({
      conversation,
      issues: issues("conversation"),
      language: targetLanguage,
    }),
    patternTable: build(
      content.patternTable && toPatternTableContent(content.patternTable),
      issues("patternTable"),
    ),
  };
}

/** Why each activity the writer wrote was left out of its lesson. */
export function listDroppedLanguageActivities(
  input: Parameters<typeof buildLanguageActivities>[0],
) {
  return Object.entries(buildLanguageActivities(input)).flatMap(([template, built]) =>
    built.issues.length > 0 ? [`The ${template} was left out: ${built.issues.join("; ")}`] : [],
  );
}
