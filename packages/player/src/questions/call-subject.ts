"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { createContext, use } from "react";

type CallAbout = "call" | "speakingMock" | "task";

export type CallSuggestion =
  | { kind: "approach" | "estimate" | "missedGoal" | "otherWay" | "practiceFirst" | "practiceNext" }
  | { kind: "word"; word: string };

type CallSubject = { about: CallAbout; suggestions: CallSuggestion[] };

type CallFacts = {
  examTask: { criteria: readonly { key: string }[] } | null;
  kind: LanguageConversationView["kind"];
  objectives: readonly { met: boolean }[];
  result: {
    feedback:
      | { improve: object | null; kind: "call"; pronunciation: readonly { word: string }[] }
      | { criteria: readonly { criterion: string }[]; kind: "examSpeaking" }
      | { kind: "speakingMock" }
      | null;
  } | null;
};

const MAX_SUGGESTIONS = 2;

function getCallAbout({ examTask, kind }: CallFacts): CallAbout {
  if (kind === "speakingMock") {
    return "speakingMock";
  }

  return examTask ? "task" : "call";
}

function pickPracticeSuggestions({ objectives, result }: CallFacts): CallSuggestion[] {
  const feedback = result?.feedback?.kind === "call" ? result.feedback : null;

  if (!feedback) {
    return [{ kind: "approach" }];
  }

  const word = feedback.pronunciation[0]?.word;

  const fitting: (CallSuggestion | false)[] = [
    objectives.some((objective) => !objective.met) && { kind: "missedGoal" },
    feedback.improve !== null && { kind: "otherWay" },
    word !== undefined && { kind: "word", word },
    { kind: "practiceNext" },
  ];

  return fitting.filter((suggestion) => suggestion !== false).slice(0, MAX_SUGGESTIONS);
}

/** As the result draws it: a speaking mock's band, or a task criterion with a grade. */
function hasEstimate({ examTask, result }: CallFacts): boolean {
  const feedback = result?.feedback;

  if (feedback?.kind === "speakingMock") {
    return true;
  }

  return (
    feedback?.kind === "examSpeaking" &&
    feedback.criteria.some((grade) =>
      examTask?.criteria.some((criterion) => criterion.key === grade.criterion),
    )
  );
}

export function getCallSubject(call: CallFacts): CallSubject {
  const about = getCallAbout(call);

  if (about === "call") {
    return { about, suggestions: pickPracticeSuggestions(call) };
  }

  return {
    about,
    suggestions: hasEstimate(call)
      ? [{ kind: "estimate" }, { kind: "practiceFirst" }]
      : [{ kind: "practiceFirst" }],
  };
}

export const CallSubjectContext = createContext<CallSubject>({
  about: "call",
  suggestions: [{ kind: "practiceNext" }],
});

export function useCallSubject(): CallSubject {
  return use(CallSubjectContext);
}
