import "server-only";
import {
  type CallObjectiveContext,
  type CallScopeContext,
} from "@zoonk/ai/tasks/lessons/call-scope-context";
import { type CallFeedback } from "../../language/conversations/conversation-contract";
import {
  SPEAKING_MOCK_SCALES,
  getSpeakingMockRating,
} from "../../language/conversations/speaking-mock-format";
import { getSpeakingFormat, getSpeakingTask } from "../../language/exam-speaking/speaking-formats";
import { type CallSubject } from "./call-subject";

type CallView = CallSubject["call"];
type Feedback = NonNullable<NonNullable<CallView["result"]>["feedback"]>;
type MockFeedback = Extract<Feedback, { kind: "speakingMock" }>;
type TaskFeedback = Extract<Feedback, { kind: "examSpeaking" }>;
type CallObjective = CallView["objectives"][number];

function toObjective({
  notes,
  objective,
}: {
  notes: CallFeedback["missedGoals"];
  objective: CallObjective;
}): CallObjectiveContext {
  const note = objective.met ? null : notes.find((entry) => entry.label === objective.label);

  return {
    description: objective.description,
    label: objective.label,
    met: objective.met,
    note: note ? { better: note.better, said: note.said, why: note.why } : null,
  };
}

function toObjectives(call: CallView): CallObjectiveContext[] {
  const feedback = call.result?.feedback;
  const notes = feedback?.kind === "call" ? feedback.missedGoals : [];

  return call.objectives.map((objective) => toObjective({ notes, objective }));
}

function toMockReview(feedback: MockFeedback): CallScopeContext["review"] {
  const rating = getSpeakingMockRating(feedback.exam);
  const names = new Map(rating.criteria.map((criterion) => [criterion.key, criterion.name]));
  const scale = SPEAKING_MOCK_SCALES[feedback.exam];

  return {
    criteria: feedback.criteria.map((grade) => ({
      estimate: { high: grade.bandHigh, low: grade.bandLow },
      evidence: grade.evidence,
      name: names.get(grade.criterion) ?? grade.criterion,
      tip: grade.tip,
    })),
    exam: rating.title,
    focus: names.get(feedback.focus) ?? feedback.focus,
    kind: "speakingMock",
    overall: { high: feedback.overall.bandHigh, low: feedback.overall.bandLow },
    scale: { max: scale.maxBand, min: scale.minBand },
  };
}

function toTaskReview({
  call,
  feedback,
}: {
  call: CallView;
  feedback: TaskFeedback;
}): CallScopeContext["review"] {
  const criteria = call.examTask?.criteria ?? [];
  const names = new Map(criteria.map((criterion) => [criterion.key, criterion.name]));

  return {
    brief: feedback.brief,
    criteria: feedback.criteria.map((grade) => ({
      estimate: grade.estimate,
      evidence: grade.evidence,
      name: names.get(grade.criterion) ?? grade.criterion,
      standing: grade.standing,
      tip: grade.tip,
    })),
    focus: names.get(feedback.focus) ?? feedback.focus,
    heard: feedback.heard,
    kind: "examSpeaking",
  };
}

function toReview(call: CallView): CallScopeContext["review"] {
  const feedback = call.result?.feedback;

  if (!feedback) {
    return null;
  }

  switch (feedback.kind) {
    case "call":
      return {
        encouragement: feedback.encouragement,
        improve: feedback.improve,
        kind: "call",
        pronunciation: feedback.pronunciation,
        wentWell: feedback.wentWell,
      };
    case "speakingMock":
      return toMockReview(feedback);
    case "examSpeaking":
      return toTaskReview({ call, feedback });
    default:
      return feedback satisfies never;
  }
}

function toExamTask(call: CallView): CallScopeContext["examTask"] {
  const { examTask } = call;

  if (!examTask) {
    return null;
  }

  const format = getSpeakingFormat(examTask);
  const task = format ? getSpeakingTask({ format, task: examTask.task.key }) : null;
  const { instructions, photos, prompts, summary, table, text } = examTask.card;

  return {
    card: { instructions, photos: photos.map((photo) => photo.alt), prompts, summary, table, text },
    exam: examTask.title,
    level: examTask.level,
    task: { brief: task?.brief ?? null, name: examTask.task.name, role: examTask.task.role },
  };
}

/** Exam calls draw no stars or pass on their result, so the buddy never reads one. */
function toResult({
  call,
  usedHelp,
}: {
  call: CallView;
  usedHelp: boolean;
}): CallScopeContext["result"] {
  const { result } = call;
  const rolePlay = call.kind === "practice" || call.kind === "checkpoint";

  if (!result || !rolePlay) {
    return null;
  }

  return {
    brainPower: result.brainPower,
    challenge: call.challenge,
    passed: result.passed,
    stars: { everyGoal: call.objectives.every((goal) => goal.met), withoutHelp: !usedHelp },
  };
}

/** What the call's result shows, never its character's private notes, audio or transcript. */
export function buildCallContextSnapshot(subject: CallSubject): CallScopeContext {
  const { call } = subject;

  return {
    call: {
      kind: call.kind,
      level: call.level,
      minutes: call.minutes,
      spokenSeconds: call.result?.spokenSeconds ?? 0,
      targetLanguage: call.targetLanguage,
      targetRegion: subject.targetRegion,
      title: call.title,
      unit: call.unit?.title ?? null,
      usedHelp: subject.usedHelp,
    },
    examTask: toExamTask(call),
    language: subject.language,
    objectives: toObjectives(call),
    result: toResult({ call, usedHelp: subject.usedHelp }),
    review: toReview(call),
    scenario: {
      character: call.character,
      hints: call.hints,
      openingLine: call.openingLine,
      situation: call.situation,
    },
    scope: { kind: "call" },
    version: 1,
  };
}
