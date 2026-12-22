import { type CefrLevel } from "@zoonk/utils/cefr";
import { getPromptVersion } from "@zoonk/utils/prompt-version";
import { type ReadingScript, getStoredScript } from "@zoonk/utils/reading-script";
import {
  appendStoredScriptRule,
  getLanguagePromptContext,
  getPromptVarietyName,
} from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type GenerateConversationScenarioSchema } from "./conversation-scenario";
import {
  SPEAKING_EXAM_VARIETIES,
  type SpeakingExam,
  type SpeakingMockExam,
} from "./exam-speaking-exams";
import examTaskTemplate from "./live-conversation-exam-task.prompt.md";
import template from "./live-conversation-instructions.prompt.md";
import latinCaptions from "./live-conversation-latin-captions.prompt.md";
import rolePlayTemplate from "./live-conversation-role-play.prompt.md";
import toeflMockTemplate from "./live-conversation-speaking-mock-toefl.prompt.md";
import speakingMockTemplate from "./live-conversation-speaking-mock.prompt.md";

/**
 * The same limits the scenario's opening line and hints follow, so the call sounds like the unit.
 */
const LEVEL_RULES: Record<CefrLevel, string> = {
  A1: [
    "The learner is a beginner (A1). Use very short sentences of about 3 to 6 words, the most common everyday words and the present tense. Speak slowly and clearly. When a question is hard, offer a choice.",
    'Keep each sentence to one clause, in whatever language you speak: no "if…", "because…" or "that…" clause, and no subjunctive. The set polite phrases beginners learn first ("Would you like…?", "I\'d like…") are fine.',
    'To offer to do something, use two short sentences: say what you can do, then check with a yes-or-no question ("I can help you. Okay?"). Never "do you want me to…" or its equivalent in your language.',
  ].join("\n- "),
  A2: "The learner is at A2. Use short, simple sentences of up to about 10 words and common everyday words. Simple past and future forms are fine; avoid idioms and slang. Speak slowly and clearly.",
  B1: "The learner is at B1. Use clear, natural sentences of up to about 15 words and common vocabulary. Avoid rare idioms and slang. Speak at a relaxed pace.",
  B2: "The learner is at B2. Speak naturally at a normal pace, with some less common words and everyday idioms when they fit.",
  C1: "The learner is at C1. Speak naturally and fluently, with idioms and nuance, as with a native speaker.",
  C2: "The learner is at C2. Speak exactly as you would with a native speaker.",
};

/**
 * An exam keeps its standard wording at every level. IELTS's examiner picks Part 3 questions the
 * candidate can engage with; TOEFL gives every candidate the same items, so nothing changes.
 */
const SPEAKING_MOCK_LEVEL_RULES: Record<SpeakingMockExam, (level: CefrLevel) => string> = {
  ielts: (level) =>
    `Keep the test's standard wording at every level. The candidate is around ${level}, so in Part 3 choose questions they can engage with.`,
  toefl: () =>
    "Say the sentences and questions from your notes exactly as written, at a natural pace, whatever the candidate's level: the real test gives every candidate the same items.",
};

const SPEAKING_MOCK_TEMPLATES: Record<SpeakingMockExam, string> = {
  ielts: speakingMockTemplate,
  toefl: toeflMockTemplate,
};

type ExamTaskRole = {
  exam: SpeakingExam;
  title: string;
  task: { brief: string; name: string; role: "examiner" | "partner" };
  card: { instructions: readonly string[]; prompts: readonly string[] };
};

type LiveConversationRole =
  | { kind: "unit" }
  | { exam: SpeakingMockExam; kind: "speakingMock" }
  | { examTask: ExamTaskRole; kind: "examTask" };

type LiveConversationLanguages = {
  targetLanguage: string;
  /** The learner's country, snapshotted with the call. */
  targetRegion?: string | null;
  learnerLanguage: string;
};

export type LiveConversationInstructionsParams = LiveConversationRole &
  LiveConversationLanguages & {
    continuesCall: boolean;
    /** GPT-Live delegates to a backend unless told never to; Gemini Live has none. */
    delegates?: boolean;
    readingScript?: ReadingScript | null;
    scenario: GenerateConversationScenarioSchema & { objectives?: Objective[] };
    level: CefrLevel;
    /** A memory fact a role-play character may bring up. Other roles leave it out. */
    learnerNote?: string;
  };

/**
 * An examiner keeps the exam's standard wording at every level, as the real one does; the other
 * candidate talks like someone sitting the same exam, at its level.
 */
function getExamTaskLevelRules({ examTask, level }: { examTask: ExamTaskRole; level: CefrLevel }) {
  if (examTask.task.role === "partner") {
    return `You speak like another candidate sitting ${examTask.title}. ${LEVEL_RULES[level]}`;
  }

  return `Keep the exam's standard wording at every level: the candidate is preparing for ${examTask.title}.`;
}

function getRoleRules(params: LiveConversationRole & { learnerNote?: string; level: CefrLevel }): {
  levelRules: string;
  template: string;
  variants: Readonly<Record<string, boolean>>;
} {
  if (params.kind === "unit") {
    return {
      levelRules: LEVEL_RULES[params.level],
      template: rolePlayTemplate,
      variants: { learnerNote: Boolean(params.learnerNote) },
    };
  }

  if (params.kind === "examTask") {
    const { role } = params.examTask.task;

    return {
      levelRules: getExamTaskLevelRules({ examTask: params.examTask, level: params.level }),
      template: examTaskTemplate,
      variants: { examiner: role === "examiner", partner: role === "partner" },
    };
  }

  return {
    levelRules: SPEAKING_MOCK_LEVEL_RULES[params.exam](params.level),
    template: SPEAKING_MOCK_TEMPLATES[params.exam],
    variants: {},
  };
}

/**
 * Changes with the templates and level rules, never with a scenario, so conversations group by it.
 */
export const LIVE_CONVERSATION_PROMPT_VERSION = getPromptVersion({
  systemPrompt: [
    template,
    latinCaptions,
    rolePlayTemplate,
    examTaskTemplate,
    ...Object.values(SPEAKING_MOCK_TEMPLATES),
    ...Object.values(LEVEL_RULES),
    ...Object.values(SPEAKING_MOCK_LEVEL_RULES).map((rules) => rules("A1")),
  ].join("\n"),
});

/** Replacement functions keep "$" in scenario text from acting as a pattern. */
function fillTemplate(text: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce(
    (filled, [key, value]) => filled.replaceAll(`{{${key}}}`, () => value),
    text,
  );
}

type Objective = { description: string; label: string };

function formatObjectives(objectives: Objective[] = []): string {
  return objectives
    .map((objective) => `- "${objective.label}": ${objective.description}`)
    .join("\n");
}

function formatCard(card: ExamTaskRole["card"]): string {
  return [...card.instructions, ...card.prompts.map((prompt) => `  - ${prompt}`)]
    .map((line) => `  ${line}`)
    .join("\n");
}

function getExamTaskValues(params: LiveConversationRole): Record<string, string> {
  if (params.kind !== "examTask") {
    return {};
  }

  const { examTask } = params;

  return {
    CARD: formatCard(examTask.card),
    EXAM: examTask.title,
    STAND_IN: examTask.task.role === "partner" ? "candidate" : "examiner",
    TASK: examTask.task.name,
    TASK_BRIEF: examTask.task.brief,
  };
}

/** The learner's country's variety; an exam's examiner speaks the exam's own. */
export function hasLiveCallVariety(
  params: LiveConversationRole & LiveConversationLanguages,
): boolean {
  return (
    params.kind !== "examTask" &&
    getPromptVarietyName({ language: params.targetLanguage, region: params.targetRegion }) !== null
  );
}

/** An exam's examiner speaks its own variety: Cambridge's British English, DELE's Spain Spanish. */
export function getLiveConversationLanguageName(
  params: LiveConversationRole & LiveConversationLanguages,
): string {
  if (params.kind === "examTask") {
    return SPEAKING_EXAM_VARIETIES[params.examTask.exam];
  }

  return getLanguagePromptContext({
    targetLanguage: params.targetLanguage,
    targetRegion: params.targetRegion,
    userLanguage: params.learnerLanguage,
  }).targetLanguageName;
}

export function buildLiveConversationInstructions(
  params: LiveConversationInstructionsParams,
): string {
  const { continuesCall, learnerLanguage, scenario, targetLanguage } = params;

  const { userLanguageName } = getLanguagePromptContext({
    targetLanguage,
    userLanguage: learnerLanguage,
  });

  const targetLanguageName = getLiveConversationLanguageName(params);
  const variety = hasLiveCallVariety(params);
  const { levelRules, template: roleTemplate, variants } = getRoleRules(params);

  const role = fillTemplate(
    selectPromptVariants({
      template: roleTemplate,
      variants: { ...variants, starting: !continuesCall, variety },
    }),
    {
      ...getExamTaskValues(params),
      CHARACTER_BRIEF: scenario.characterBrief,
      CHARACTER_NAME: scenario.character.name,
      CHARACTER_PLACE: scenario.character.place,
      CHARACTER_ROLE: scenario.character.role,
      HINTS: scenario.hints.map((hint) => `- "${hint}"`).join("\n"),
      LEARNER_NOTE: params.learnerNote ?? "",
      OPENING_LINE: scenario.openingLine,
      SITUATION: scenario.situation,
      TITLE: scenario.title,
    },
  );

  const call = selectPromptVariants({
    template,
    variants: {
      delegates: params.delegates === true,
      resuming: continuesCall,
      rolePlay: params.kind === "unit",
      variety,
    },
  }).replace("{{ROLE}}", () => role.trim());

  const scriptRule =
    getStoredScript(targetLanguage) === "Cyrl" && params.readingScript === "Latn"
      ? `${call.trimEnd()}\n\n${latinCaptions}`
      : appendStoredScriptRule({ targetLanguage, template: call });

  const instructions = fillTemplate(scriptRule, {
    LEARNER_LANGUAGE: userLanguageName,
    LEVEL_RULES: levelRules,
    OBJECTIVES: formatObjectives(scenario.objectives),
    TARGET_LANGUAGE: targetLanguageName,
  });

  return instructions.trim();
}
