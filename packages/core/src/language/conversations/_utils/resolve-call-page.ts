import "server-only";
import { readBlockPayload } from "../../../sessions/block-payload";
import {
  findExamSpeakingSetup,
  hasSpeakingAccess,
} from "../../exam-speaking/_utils/exam-speaking-setup";
import { loadLastTries } from "../../exam-speaking/_utils/speaking-last-tries";
import { findWaitingExamTask } from "../../exam-speaking/_utils/start-exam-task";
import { getSpeakingTask } from "../../exam-speaking/speaking-formats";
import { toSpeakingTaskPreview } from "../../exam-speaking/speaking-views";
import { inLearnerScript } from "../../reading-script/_utils/learner-script";
import { type CallPage, type CallSource } from "../call-page-contract";
import { type CallWriting } from "../call-writing-contract";
import { type LanguageConversationIntro } from "../checkpoint-call-contract";
import { resolveCheckpointCallScenario, toCheckpointScenarioUnit } from "./checkpoint-block";
import { findCheckpointBlock } from "./checkpoint-call";
import { toScenarioUnit } from "./conversation-scenario";
import { loadCallLengths } from "./practice-call";
import { personalGoal, practiceSource } from "./practice-source";
import { findSpeakingMockSetup, findWaitingSpeakingMock } from "./speaking-mock";

type SourceDetails = Pick<CallPage, "title"> &
  Partial<
    Pick<
      CallPage,
      "activity" | "intro" | "mock" | "plusRequired" | "previewId" | "speakingTask" | "topics"
    >
  > & { conversationId?: string; writing?: CallWriting };

type Request = { source: CallSource; userId: string };

async function checkpoint({
  blockId,
  userId,
}: {
  blockId: string;
  userId: string;
}): Promise<SourceDetails | null> {
  const found = await findCheckpointBlock({ blockId, userId });

  if (
    found.status !== "ready" ||
    found.block.status === "completed" ||
    found.block.status === "skipped"
  ) {
    return null;
  }

  const { goal, targetLanguage, unit } = found.checkpoint;

  const { level, scenario, targetRegion } = await resolveCheckpointCallScenario({
    checkpoint: readBlockPayload(found.block).checkpoint,
    goal,
    targetLanguage,
    unit,
    userId,
  });

  const writing: CallWriting = {
    kind: "unitScenario",
    level,
    targetRegion,
    unit: toScenarioUnit(toCheckpointScenarioUnit({ goal, targetLanguage, unit })),
    userId,
  };

  return { title: unit.title, topics: unit.objectives, writing: scenario ? undefined : writing };
}

async function readExam({ source, userId }: Request): Promise<SourceDetails | null> {
  const { goalId } = source;

  if (!goalId) {
    return null;
  }

  if (source.kind === "speakingMock") {
    const setup = await findSpeakingMockSetup({ goalId, userId });

    if (!setup) {
      return null;
    }

    const waiting = await findWaitingSpeakingMock(setup);

    return {
      conversationId: waiting?.id,
      mock: setup.exam,
      title: setup.goal.title,
      topics: [setup.exam.toUpperCase()],
      writing: waiting ? undefined : { goalId, kind: "speakingMock", userId },
    };
  }

  const setup = await findExamSpeakingSetup({ goalId, userId });

  const task =
    setup && source.task ? getSpeakingTask({ format: setup.format, task: source.task }) : null;

  if (!task || !setup) {
    return null;
  }

  const [waiting, open, lastTries] = await Promise.all([
    findWaitingExamTask({ ...setup, task }),
    hasSpeakingAccess(goalId),
    loadLastTries(setup),
  ]);

  return {
    activity: task.activity,
    conversationId: waiting?.id,
    plusRequired: !open,
    speakingTask: toSpeakingTaskPreview({ format: setup.format, lastTries, task }),
    title: setup.format.title,
    topics: [task.name],
    writing: waiting ? undefined : { goalId, kind: "examTask", task: task.key, userId },
  };
}

async function readSource({
  source,
  userId,
  minutes,
}: Request & { minutes: number }): Promise<SourceDetails | null> {
  if (source.kind === "checkpoint") {
    return source.blockId ? checkpoint({ blockId: source.blockId, userId }) : null;
  }

  if (source.kind === "speakingMock" || source.kind === "examSpeaking") {
    return readExam({ source, userId });
  }

  if (source.kind === "personal" && !source.scenarioId) {
    const goal = source.goalId ? await personalGoal({ goalId: source.goalId, userId }) : null;
    return goal ? { title: goal.title } : null;
  }

  const data = await practiceSource({ reading: true, source, userId });

  if (!data || data === "notLanguage") {
    return null;
  }

  const { title, topics, scenario, writing, level, targetLanguage, previewId } = data;

  if (!scenario) {
    return { title, topics, writing };
  }

  const intro: LanguageConversationIntro = {
    challenge: null,
    character: scenario.character,
    exam: null,
    examTask: null,
    kind: "practice",
    level,
    minutes,
    situation: scenario.situation,
    targetLanguage,
    title: scenario.title,
  };

  return {
    intro: await inLearnerScript(intro, { language: targetLanguage, userId }),
    previewId,
    title: scenario.title,
  };
}

export async function resolveCallPage(request: Request) {
  const call = await loadCallLengths();
  const data = await readSource({ ...request, minutes: call.defaultMinutes });

  if (!data) {
    return null;
  }

  const page: CallPage = {
    ...(data.activity && { activity: data.activity }),
    call: {
      ...call,
      character: data.intro
        ? { name: data.intro.character.name, role: data.intro.character.role }
        : null,
    },
    conversationId: data.conversationId ?? null,
    intro: data.intro ?? null,
    mock: data.mock ?? null,
    plusRequired: data.plusRequired ?? false,
    previewId: data.previewId ?? null,
    speakingTask: data.speakingTask ?? null,
    title: data.title,
    topics: data.topics ?? [],
  };

  return { page, writing: data.writing };
}
