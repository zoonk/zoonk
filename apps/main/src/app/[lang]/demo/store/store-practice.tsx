"use client";
import { type DemoReviewStory } from "@/components/demo/demo-practice-story";
import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { ConversationLive } from "@zoonk/learn/language/conversation/conversation-live";
import { MockScreen } from "@zoonk/learn/mock/mock-screen";
import { type ComponentProps, useMemo } from "react";

const REMAINING_MS = 222_000;
const ignore = () => null;
const empty = () => Promise.resolve(null);

export function LiveExample({ conversation }: { conversation: LanguageConversationView }) {
  const spanish = conversation.targetLanguage === "es";

  const turns = [
    { speaker: "character" as const, text: conversation.openingLine },
    {
      speaker: "learner" as const,
      text: spanish ? "Sí. ¿Cuánto renta?" : "Yes. How much is rent?",
    },
    {
      speaker: "character" as const,
      text: spanish ? "Son ocho mil pesos al mes." : "It’s £900 a month.",
    },
    {
      speaker: "learner" as const,
      text: spanish ? "¿Incluye la luz?" : "Is the electricity included?",
    },
  ];

  const call: ComponentProps<typeof ConversationLive>["call"] = {
    continuing: false,
    elapsedSeconds: 74,
    end: ignore,
    error: null,
    finish: empty,
    getCallSoFar: () => ({
      connectionId: null,
      examCuesSent: 0,
      metLabels: [],
      spokenMs: 74_000,
      turns: turns.map((turn) => ({ ...turn, endMs: null, startMs: null })),
    }),
    leave: ignore,
    limit: null,
    metLabels: [],
    micBlocked: false,
    microphoneProblem: null,
    muted: false,
    onTyping: ignore,
    phase: "live",
    reconnecting: false,
    sendText: ignore,
    settle: empty,
    start: () => Promise.resolve(),
    toggleMute: ignore,
    turn: {
      characterSpeaking: false,
      greeted: true,
      learnerSpeaking: false,
      quietHint: false,
      reason: null,
      saidGoodbye: false,
      spokeOutLoud: true,
    },
    turns,
  };

  return (
    <ConversationLive conversation={conversation} call={call} grading={false} onEnd={ignore} />
  );
}

function timed({ review, sections }: DemoReviewStory): MockView {
  const questions = review.map(
    ({ question, itemId, number, correctAnswer, learnerAnswer }, index) => ({
      area: null,
      context: null,
      entry: null,
      format: "multipleChoice" as const,
      image: null,
      itemId,
      number,
      options:
        index === 0
          ? [learnerAnswer ?? "20%", correctAnswer ?? "25%", "30%", "35%"]
          : [correctAnswer ?? "", "42", "50", "75"],
      question,
      select: null,
      set: null,
      skillId: "skill",
      unit: null,
      visual: null,
    }),
  );

  const minutes = 5;

  return {
    adapt: null,
    blockId: "demo",
    brainPower: 0,
    breakUntil: null,
    ceremony: null,
    certificates: [],
    checklist: [],
    current: {
      changedItemIds: [],
      changesLeft: null,
      deadline: new Date(Date.now() + REMAINING_MS).toISOString(),
      drafts: [
        {
          answer: { selectedIndex: 0 },
          durationMs: 40_000,
          flagged: true,
          itemId: questions[0]?.itemId ?? "",
        },
      ],
      kind: null,
      pace: null,
      plays: [],
      questionTotal: questions.length,
      questions,
      resume: 0,
      section: 0,
    },
    date: "2026-11-03",
    day: null,
    essays: [],
    examDocument: "notice",
    examName: null,
    examQuestions: questions.length,
    fullLength: false,
    goalId: "demo",
    leftOut: [],
    minutes,
    missionMoment: null,
    mistakes: [],
    mockId: "mock",
    number: 2,
    passMarks: null,
    planItemId: "mock-item",
    practiceAvailable: false,
    purpose: "planned",
    questions: questions.length,
    reached: { energy: null, level: null },
    result: null,
    reusedQuestions: 0,
    review: [],
    scoreNotes: { counts: "rightAnswers", noticeScoring: null, relative: false, scale: null },
    scoring: "raw",
    scoringNote: null,
    sections: sections.map((section) => ({ ...section, minutes, status: "current" })),
    sessionId: null,
    settling: false,
    shape: { area: null, day: null, kind: "half" },
    sizeSource: {
      formats: "notice",
      material: false,
      pastEdition: null,
      questions: "notice",
      subjects: "notice",
      time: "notice",
    },
    speaking: null,
    startTime: null,
    status: "running",
    timeZone: "UTC",
    trueFalseLabels: "trueFalse",
    verdict: null,
    week: null,
  };
}
export function TimedExample({ review }: { review: DemoReviewStory }) {
  const mock = useMemo(() => timed(review), [review]);

  return (
    <MockScreen
      actions={{
        adapt: empty,
        answer: empty,
        endBreak: empty,
        exportFile: empty,
        finish: empty,
        gradeEssays: empty,
        onEssayGraded: ignore,
        play: empty,
        readResult: empty,
        refresh: ignore,
        startSpeaking: empty,
        submit: empty,
      }}
      buddy={null}
      hrefs={{ again: "#", continue: "#", exit: "#", mistakes: () => "#", speakingTask: () => "#" }}
      mock={mock}
    />
  );
}
