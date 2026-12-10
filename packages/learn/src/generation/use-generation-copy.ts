"use client";

import { useExtracted } from "next-intl";
import { type NumberedLines } from "./_utils/detail-line";
import {
  useConversationCallCopy,
  useExamSpeakingCopy,
  useSpeakingMockCopy,
  useSpeakingPaperCopy,
} from "./call-generation-copy";
import { type KindCopy, type PhaseCopy } from "./generation-copy-types";
import { type GenerationKind } from "./generation-kinds";
import { useChallengeCopy, useLessonCopy } from "./lesson-generation-copy";

function useQuestionLines() {
  const t = useExtracted();

  return ({ count }: { count: number }): NumberedLines => ({
    count,
    line: (number) => t("Writing question {number}…", { number: String(number) }),
    review: t("Checking the answers…"),
  });
}

function useGoalPhaseCopy() {
  const t = useExtracted();

  return {
    goal: {
      label: t("Reading your goal"),
      lines: [t("Reading your answers…"), t("Deciding how deep to go…")],
    },
    // The `notice` phase only runs for a test built from the learner's own material.
    notice: {
      label: t("Reading your material"),
      lines: [t("Finding the topics it covers…"), t("Putting them in the order it teaches…")],
    },
    skills: {
      label: t("Choosing what to learn"),
      lines: [
        t("Listing what your goal asks for…"),
        t("Putting the topics in order…"),
        t("Checking nothing important is missing…"),
      ],
    },
  } satisfies Record<string, PhaseCopy>;
}

function useUnderstandingCopy(): KindCopy<"understanding"> {
  const t = useExtracted();

  return {
    name: t("Reading your goal"),
    phases: {
      dates: {
        label: t("Checking the exam dates"),
        lines: [t("Looking up the exam calendar…"), t("Finding the dates for your year…")],
      },
      read: {
        label: t("Reading your goal"),
        lines: [
          t("Reading what you wrote…"),
          t("Working out what you want to reach…"),
          t("Checking if it's an exam, a language or a subject…"),
        ],
      },
    },
  };
}

function useCurriculumCopy(): KindCopy<"curriculum"> {
  const t = useExtracted();
  const goal = useGoalPhaseCopy();

  return {
    name: t("Building your plan"),
    phases: {
      ...goal,
      plan: {
        label: t("Putting your lessons in order"),
        lines: [
          t("Finding lessons for your goal…"),
          t("Ordering the skills so each builds on the last…"),
          t("Saving your plan…"),
        ],
      },
    },
  };
}

function usePlacementCopy(): KindCopy<"placement"> {
  const t = useExtracted();
  const questionLines = useQuestionLines();
  const goal = useGoalPhaseCopy();

  return {
    name: t("Getting your test ready"),
    phases: {
      ...goal,
      questions: {
        label: t("Writing your questions"),
        lines: [t("Picking the skills to ask about…")],
        numbered: questionLines({ count: 6 }),
      },
    },
  };
}

function useFirstLessonCopy(): KindCopy<"firstLesson"> {
  const t = useExtracted();
  const goal = useGoalPhaseCopy();

  return {
    name: t("Getting your first lessons ready"),
    phases: {
      ...goal,
      day: {
        label: t("Planning your first lessons"),
        lines: [t("Finding lessons for your goal…"), t("Choosing where to start…")],
      },
    },
  };
}

function useCourseOutlineCopy(): KindCopy<"courseOutline"> {
  const t = useExtracted();
  const { skills } = useGoalPhaseCopy();

  return {
    name: t("Outlining your courses"),
    phases: {
      outline: {
        label: t("Outlining your courses"),
        lines: [t("Starting with the part you'll reach first…")],
        numbered: {
          count: 6,
          line: (number) => t("Outlining chapter {number}…", { number: String(number) }),
          review: t("Checking the chapters flow…"),
        },
      },
      plan: {
        label: t("Choosing your courses"),
        lines: [t("Finding courses for your goal…"), t("Saving your plan…")],
      },
      skills,
    },
  };
}

function useLevelTestBankCopy(): KindCopy<"levelTestBank"> {
  const t = useExtracted();

  return {
    name: t("Preparing your level test"),
    phases: {
      bank: {
        label: t("Getting the questions ready"),
        lines: [
          t("Choosing texts from beginner to advanced…"),
          t("Writing the reading questions…"),
          t("Writing the listening questions…"),
          t("Checking each question has one right answer…"),
        ],
      },
    },
  };
}

function useExplanationCopy(): KindCopy<"explanation"> {
  const t = useExtracted();

  return {
    name: t("Writing your explanation"),
    phases: {
      find: {
        label: t("Checking if someone asked it before"),
        lines: [t("Looking for a matching explanation…")],
      },
      read: { label: t("Reading your question"), lines: [t("Reading your question…")] },
      write: {
        label: t("Writing about 5 short screens"),
        lines: [t("Writing the explanation…"), t("Adding an example…"), t("Checking the facts…")],
      },
    },
  };
}

function useTestOutQuestionsCopy(): KindCopy<"testOutQuestions"> {
  const t = useExtracted();
  const questionLines = useQuestionLines();

  return {
    name: t("Writing your questions"),
    phases: {
      questions: {
        label: t("Writing questions on this chapter"),
        lines: [t("Picking the skills to ask about…")],
        numbered: questionLines({ count: 8 }),
      },
    },
  };
}

function useChallengeQuestionsCopy(): KindCopy<"challengeQuestions"> {
  const t = useExtracted();
  const questionLines = useQuestionLines();

  return {
    name: t("Writing your challenge"),
    phases: {
      questions: {
        label: t("Writing questions on what you studied"),
        lines: [t("Picking the skills to ask about…")],
        numbered: questionLines({ count: 10 }),
      },
    },
  };
}

function useMockPaperCopy(): KindCopy<"mockPaper"> {
  const t = useExtracted();

  return {
    name: t("Getting your mock exam ready"),
    phases: {
      listening: { label: t("Recording the listening"), lines: [] },
      questions: { label: t("Writing the questions"), lines: [] },
      texts: {
        label: t({
          description:
            "A step while we prepare a mock exam: writing the passages, cases and charts that several of its questions are about.",
          message: "Writing the texts",
        }),
        lines: [],
      },
    },
  };
}

function useWritingPromptCopy(): KindCopy<"writingPrompt"> {
  const t = useExtracted();

  return {
    name: t("Writing your question"),
    // One model call: its wait shows no steps (`IndeterminateWait`), so this names the run only.
    phases: { question: { label: t("Writing your question"), lines: [] } },
  };
}

function useSetupLessonCopy(): KindCopy<"setupLesson"> {
  const t = useExtracted();

  return {
    name: t("Adding a setup lesson"),
    phases: {
      write: {
        label: t("Writing the setup for your device"),
        lines: [
          t("Checking what the tool needs…"),
          t("Writing the steps to install it…"),
          t("Adding a quick check that it works…"),
        ],
      },
    },
  };
}

/** Hooks can't be skipped, so every kind's copy is built and the wait reads its own. */
export function useGenerationCopy(kind: GenerationKind): {
  name: string;
  phases: Record<string, PhaseCopy>;
} {
  const placement = usePlacementCopy();

  const copy = {
    challenge: useChallengeCopy(),
    challengeQuestions: useChallengeQuestionsCopy(),
    conversationCall: useConversationCallCopy(),
    courseOutline: useCourseOutlineCopy(),
    curriculum: useCurriculumCopy(),
    examSpeaking: useExamSpeakingCopy(),
    explanation: useExplanationCopy(),
    firstLesson: useFirstLessonCopy(),
    lesson: useLessonCopy(),
    levelTestBank: useLevelTestBankCopy(),
    mockPaper: useMockPaperCopy(),
    placement,
    placementQuestions: placement,
    setupLesson: useSetupLessonCopy(),
    speakingMock: useSpeakingMockCopy(),
    speakingPaper: useSpeakingPaperCopy(),
    testOutQuestions: useTestOutQuestionsCopy(),
    understanding: useUnderstandingCopy(),
    writingPrompt: useWritingPromptCopy(),
  } satisfies { [Kind in GenerationKind]: KindCopy<Kind> };

  return copy[kind];
}
