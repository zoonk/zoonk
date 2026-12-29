"use client";

import { useExtracted } from "next-intl";
import {
  useConversationCallCopy,
  useExamSpeakingCopy,
  useSpeakingMockCopy,
  useSpeakingPaperCopy,
} from "./call-generation-copy";
import { type KindCopy, type PhaseCopy } from "./generation-copy-types";
import { type GenerationKind } from "./generation-kinds";
import { useLessonCopy } from "./lesson-generation-copy";

function useGoalPhaseCopy() {
  const t = useExtracted();

  return {
    goal: { label: t("Reading your goal") },
    // The `notice` phase only runs for a test built from the learner's own material.
    notice: { label: t("Reading your material") },
    skills: { label: t("Choosing what to learn") },
  } satisfies Record<string, PhaseCopy>;
}

function useUnderstandingCopy(): KindCopy<"understanding"> {
  const t = useExtracted();

  return {
    name: t("Reading your goal"),
    phases: {
      dates: { label: t("Checking the exam dates") },
      read: { label: t("Reading your goal") },
    },
  };
}

function useCurriculumCopy(): KindCopy<"curriculum"> {
  const t = useExtracted();
  const goal = useGoalPhaseCopy();

  return {
    name: t("Building your plan"),
    phases: { ...goal, plan: { label: t("Putting your lessons in order") } },
  };
}

function usePlacementCopy(): KindCopy<"placement"> {
  const t = useExtracted();

  const goal = useGoalPhaseCopy();

  return {
    name: t("Getting your test ready"),
    phases: { ...goal, questions: { label: t("Writing your questions") } },
  };
}

function useFirstLessonCopy(): KindCopy<"firstLesson"> {
  const t = useExtracted();
  const goal = useGoalPhaseCopy();

  return {
    name: t("Getting your first lessons ready"),
    phases: { ...goal, day: { label: t("Planning your first lessons") } },
  };
}

function useCourseOutlineCopy(): KindCopy<"courseOutline"> {
  const t = useExtracted();
  const { skills } = useGoalPhaseCopy();

  return {
    name: t("Outlining your courses"),
    phases: {
      outline: { label: t("Outlining your courses") },
      plan: { label: t("Choosing your courses") },
      skills,
    },
  };
}

function useLevelTestBankCopy(): KindCopy<"levelTestBank"> {
  const t = useExtracted();

  return {
    name: t("Preparing your level test"),
    phases: { bank: { label: t("Getting the questions ready") } },
  };
}

function useExplanationCopy(): KindCopy<"explanation"> {
  const t = useExtracted();

  return {
    name: t("Writing your explanation"),
    phases: {
      find: { label: t("Checking if someone asked it before") },
      read: { label: t("Reading your question") },
      write: { label: t("Writing about 5 short screens") },
    },
  };
}

function useTestOutQuestionsCopy(): KindCopy<"skillTestQuestions" | "testOutQuestions"> {
  const t = useExtracted();

  return {
    name: t("Writing your questions"),
    phases: { questions: { label: t("Writing your questions") } },
  };
}

function useChallengeQuestionsCopy(): KindCopy<"challengeQuestions"> {
  const t = useExtracted();

  return {
    name: t("Getting the Trickster ready"),
    phases: { questions: { label: t("Writing questions on what you studied") } },
  };
}

function useMockPaperCopy(): KindCopy<"mockPaper"> {
  const t = useExtracted();

  return {
    name: t("Getting your mock exam ready"),
    phases: {
      listening: { label: t("Recording the listening") },
      questions: { label: t("Writing the questions") },
      texts: {
        label: t({
          description:
            "A step while we prepare a mock exam: writing the passages, cases and charts that several of its questions are about.",
          message: "Writing the texts",
        }),
      },
    },
  };
}

function useCvImportCopy(): KindCopy<"cvImport"> {
  const t = useExtracted();

  return {
    name: t({
      description: "While somebody's CV is read to fill their page.",
      message: "Reading your CV",
    }),
    phases: {
      fill: {
        label: t({
          description: "While somebody's CV is read: what it said goes on their page.",
          message: "Filling your page",
        }),
      },
      find: {
        label: t({
          description: "While somebody's CV is read to fill their page.",
          message: "Finding your jobs and schools",
        }),
      },
      open: {
        label: t({
          description: "While somebody's CV is read to fill their page.",
          message: "Reading your CV",
        }),
      },
    },
  };
}

function useWritingPromptCopy(): KindCopy<"writingPrompt"> {
  const t = useExtracted();

  return {
    name: t("Writing your question"),
    // One model call: its wait shows no steps (`IndeterminateWait`), so this names the run only.
    phases: { question: { label: t("Writing your question") } },
  };
}

/** Hooks can't be skipped, so every kind's copy is built and the wait reads its own. */
export function useGenerationCopy(kind: GenerationKind): {
  name: string;
  phases: Record<string, PhaseCopy>;
} {
  const placement = usePlacementCopy();

  const copy = {
    challengeQuestions: useChallengeQuestionsCopy(),
    conversationCall: useConversationCallCopy(),
    courseOutline: useCourseOutlineCopy(),
    curriculum: useCurriculumCopy(),
    cvImport: useCvImportCopy(),
    examSpeaking: useExamSpeakingCopy(),
    explanation: useExplanationCopy(),
    firstLesson: useFirstLessonCopy(),
    lesson: useLessonCopy(),
    levelTestBank: useLevelTestBankCopy(),
    mockPaper: useMockPaperCopy(),
    placement,
    placementQuestions: placement,
    skillTestQuestions: useTestOutQuestionsCopy(),
    speakingMock: useSpeakingMockCopy(),
    speakingPaper: useSpeakingPaperCopy(),
    testOutQuestions: useTestOutQuestionsCopy(),
    understanding: useUnderstandingCopy(),
    writingPrompt: useWritingPromptCopy(),
  } satisfies { [Kind in GenerationKind]: KindCopy<Kind> };

  return copy[kind];
}
