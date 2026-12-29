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
import { type ChatName } from "./lesson-order";
import { listActivityScriptProblems } from "./lesson-script";

type PatternTable = NonNullable<LanguageLessonActivities["patternTable"]>;
type Conversation = NonNullable<LanguageLessonActivities["conversation"]>;
type Sentence = LanguageLessonContent["sentences"][number];
type Line = StepContentByKind["reply"]["thread"][number];
type Reply = { content: StepContentByKind["reply"]; sentence: Sentence };
const MIN_CHAT_TURNS = 2;
const MAX_TURNS = 3;
const MIN_WORDS = 2;
const MAX_WORDS = 6;
/** What a phone's row still holds: a line over the target is asked shorter once, and never costs the chat. */
const MOST_WORDS = 8;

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
  minTurns = MIN_CHAT_TURNS,
}: {
  conversation: ReturnType<typeof resolveConversation>;
  issues: string[];
  language: string;
  minTurns?: number;
}): { content: Reply[] | null; issues: string[]; notes: string[] } {
  /** What would make the chat better, in one that plays as it is. */
  const notes: string[] = [];

  if (!conversation || issues.length > 0) {
    return { content: null, issues, notes };
  }

  if (conversation.turns.length < minTurns || conversation.turns.length > MAX_TURNS) {
    return {
      content: null,
      issues: [`A conversation needs ${minTurns} to ${MAX_TURNS} turns.`],
      notes,
    };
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

    if (correctWords.length < MIN_WORDS || correctWords.length > MOST_WORDS) {
      issues.push(
        `“${text}” has ${correctWords.length} tiles, and a reply is built from two to ${MOST_WORDS}.`,
      );
    }

    if (normalizeDistractorKey(cue).includes(normalizeDistractorKey(text))) {
      issues.push(`The cue for “${text}” has the reply in it.`);
    }

    if (thread.some((prior) => isSameText(prior.text, text))) {
      notes.push(
        `“${text}” is already in the thread, so it can be copied. Fix: change what the other person says, or the reply.`,
      );
    }

    replies.push({
      content: { cue, partner: conversation.partner, thread: [...thread] },
      sentence: reused ? sentence : { ...sentence, distractors },
    });

    thread.push(conversationLine({ ...sentence, speaker: "you", text }));
  }

  return { content: issues.length > 0 ? null : replies, issues, notes };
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

  const built = buildConversation({
    conversation,
    issues: issues("conversation"),
    language: targetLanguage,
  });

  const longest = built.content?.some(
    ({ sentence }) =>
      getArrangeBankWords({ kind: "reply", language: targetLanguage, sentence }).correctWords
        .length > MAX_WORDS,
  );

  const bare = built.content?.some(({ sentence }) => sentence.distractors.length === 0);

  const faults = [
    ...built.notes,
    ...(longest ? ["A reply is too long."] : []),
    ...(bare ? ["A reply has no extra tile, so every tile is right."] : []),
  ];

  return {
    // One added to a published lesson has no writer left to better it.
    conversation: faults.length > 0 ? { content: null, issues: faults } : built,
    patternTable: build(
      content.patternTable && toPatternTableContent(content.patternTable),
      issues("patternTable"),
    ),
  };
}

export function listDroppedLanguageActivities(
  input: Parameters<typeof buildLanguageActivities>[0],
) {
  return Object.entries(buildLanguageActivities(input)).flatMap(([template, built]) =>
    built.issues.length > 0 ? [`The ${template} was left out: ${built.issues.join("; ")}`] : [],
  );
}

type BuiltChat = ReturnType<typeof buildConversation>;

/** Every chat of a written lesson, each kept or dropped whole. */
export function buildLessonChats({
  content,
  targetLanguage,
}: {
  content: LanguageLessonContent;
  targetLanguage: string;
}): Record<ChatName, BuiltChat> {
  const buildChat = (name: ChatName, minTurns?: number): BuiltChat => {
    const conversation = resolveConversation(content[name] ?? null, content.sentences);

    const script = listActivityScriptProblems({
      activities: { conversation, patternTable: null },
      targetLanguage,
    });

    return buildConversation({
      conversation,
      issues: [...findLessonTextProblems(conversation), ...script.map(({ problem }) => problem)],
      language: targetLanguage,
      minTurns,
    });
  };

  return {
    answer: buildChat("answer", 1),
    conversation: buildChat("conversation"),
    secondConversation: buildChat("secondConversation"),
  };
}

/** The learner's lines in each chat the lesson shows, as its screens order them. */
export function listChatLines(input: Parameters<typeof buildLessonChats>[0]) {
  const chats = buildLessonChats(input);
  const linesOf = (name: ChatName) => chats[name].content?.map(({ sentence }) => sentence);

  return {
    answer: linesOf("answer"),
    conversation: linesOf("conversation"),
    secondConversation: linesOf("secondConversation"),
  };
}

const CHAT_NAMES: Record<ChatName, string> = {
  answer: "one-turn chat",
  conversation: "conversation",
  secondConversation: "second conversation",
};

const CHAT_ORDER = ["answer", "conversation", "secondConversation"] as const;

export function listDroppedChats(input: Parameters<typeof buildLessonChats>[0]): string[] {
  const chats = buildLessonChats(input);

  return CHAT_ORDER.flatMap((name) =>
    chats[name].issues.length > 0
      ? [`The ${CHAT_NAMES[name]} was left out: ${chats[name].issues.join("; ")}`]
      : [],
  );
}

/** What the writer is asked to better once: a chat left out, a reply to copy, one line asked twice. */
export function listChatProblems(input: Parameters<typeof buildLessonChats>[0]): string[] {
  const chats = buildLessonChats(input);

  const twice = CHAT_ORDER.flatMap((name) => {
    const replies = chats[name].content?.map(({ sentence }) => sentence.sentence) ?? [];

    return replies.filter(
      (line, index) => replies.findIndex((other) => isSameText(line, other)) < index,
    );
  });

  return [
    ...listDroppedChats(input),
    ...CHAT_ORDER.flatMap((name) => chats[name].notes),
    ...[...new Set(twice)].map(
      (line) =>
        `The learner answers “${line}” twice in one chat. Fix: give one of the two turns another reply, and something else to answer.`,
    ),
  ];
}
