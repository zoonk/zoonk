import {
  type LanguageLessonActivities,
  type LanguageLessonContent,
} from "@zoonk/ai/tasks/language/language-lesson";
import { readStageRules } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { segmentWords } from "@zoonk/utils/string";
import { listChatTurns } from "./lesson-chats";
import { type FootingParams } from "./lesson-footing";
import { type Template } from "./place-language-activities";
import { scriptProblem } from "./romanization";

/** What one part of a lesson writes in the language learned, and the choices one screen shows. */
type ScriptGroup = { texts: string[]; tiles?: string[] };

function listPatternTableGroups(table: LanguageLessonContent["patternTable"]): ScriptGroup[] {
  if (!table) {
    return [];
  }

  const forms = table.rows.flatMap((row) => [row.label, row.model, row.answer]);

  return [
    { texts: [table.modelWord, table.newWord, ...forms, ...table.choices], tiles: table.choices },
  ];
}

function listConversationGroups(
  conversation: LanguageLessonContent["conversation"],
): ScriptGroup[] {
  return (
    conversation?.turns.map(({ reply, them }) => ({
      texts: [them.text, reply.sentence, ...reply.distractors],
      tiles: [...segmentWords(reply.sentence), ...reply.distractors],
    })) ?? []
  );
}

type LessonTip = NonNullable<LanguageLessonContent["tip"]>;

function tipScriptGroup(tip: LessonTip): ScriptGroup {
  return {
    texts: tip.steps.flatMap(({ sentence, mistake }) =>
      mistake ? [sentence, mistake] : [sentence],
    ),
  };
}

export function languageTipScriptProblem({
  targetLanguage,
  tip,
}: {
  targetLanguage: string;
  tip: LessonTip;
}): string | null {
  return scriptProblem({ language: targetLanguage, ...tipScriptGroup(tip) });
}

function listScriptGroups(content: LanguageLessonContent): ScriptGroup[] {
  return [
    ...content.words.map((word) => {
      const choices = [word.word, ...word.distractors];
      return { texts: choices, tiles: choices };
    }),
    ...content.sentences.map((sentence) => ({
      texts: [sentence.sentence, ...sentence.distractors],
      tiles: [...segmentWords(sentence.sentence), ...sentence.distractors],
    })),
    ...content.practice.map((item) => {
      const choices = [item.answer, ...item.distractors];
      return { texts: [item.template.replace("[BLANK]", " "), ...choices], tiles: choices };
    }),
    ...(content.tip ? [tipScriptGroup(content.tip)] : []),
    ...(content.moments ?? []).map(({ answer, distractors }) => {
      const choices = [answer, ...distractors];
      return { texts: choices, tiles: choices };
    }),
    { texts: content.passage ? [content.passage.text] : [] },
    {
      texts: [
        ...(content.writing?.answers ?? []),
        ...(content.rewrites ?? []).flatMap(({ answers }) => answers),
      ],
    },
    ...listPatternTableGroups(content.patternTable),
  ];
}

/** Each place a lesson breaks its language's one stored script, for its writer to fix. */
export function listLessonScriptProblems({
  content,
  targetLanguage,
}: {
  content: LanguageLessonContent;
  targetLanguage: string;
}): string[] {
  return listScriptGroups(content).flatMap(
    (group) => scriptProblem({ language: targetLanguage, ...group }) ?? [],
  );
}

const KANJI = /\p{Script=Han}/u;

export function listKanjiProblems({ content, inputs }: FootingParams): string[] {
  const lines = [
    ...content.words.map(({ word }) => word),
    ...content.sentences.map(({ sentence }) => sentence),
    ...(content.tip?.steps ?? []).map(({ sentence }) => sentence),
    ...listChatTurns(content).flatMap(({ reply, them }) => [them.text, reply.sentence]),
  ];

  return readStageRules(inputs).kana
    ? [...new Set(lines)]
        .filter((line) => KANJI.test(line))
        .map(
          (line) =>
            `“${line}” has kanji, and this learner is still learning kana. Fix: write it all in kana, in every field that has it.`,
        )
    : [];
}

/** The activities written for a published lesson that break its language's one stored script. */
export function listActivityScriptProblems({
  activities,
  targetLanguage,
}: {
  activities: LanguageLessonActivities;
  targetLanguage: string;
}): { problem: string; template: Template }[] {
  const groups = [
    ...listPatternTableGroups(activities.patternTable).map((group) => ({
      group,
      template: "patternTable" as const,
    })),
    ...listConversationGroups(activities.conversation).map((group) => ({
      group,
      template: "conversation" as const,
    })),
  ];

  return groups.flatMap(({ group, template }) => {
    const problem = scriptProblem({ language: targetLanguage, ...group });
    return problem ? [{ problem, template }] : [];
  });
}
