"use client";

import { MemoryUpdated } from "@zoonk/learn/memory/memory-updated";
import { type LessonTutorConfig } from "@zoonk/player/lesson/lesson-player-types";
import { type LessonTutorWords } from "@zoonk/player/questions/tutor-suggestion-words";
import { useMemo } from "react";
import { useLearnerSite } from "../../components/learn/learner-site";
import { useSignUpHref } from "../../components/learn/use-sign-up-href";
import { Link } from "../../i18n/navigation";
import { undoMemoryChangesAction } from "../../settings/memory-actions";
import { getBrowserApiUrl } from "../browser-api-url";
import { getWorkflowAuthHeaders } from "../workflow/auth-headers";
import { type LearnerTutorCards } from "./use-tutor-cards";

type TutorNavigation = LessonTutorConfig["navigation"];

const renderMemoryUpdate: NonNullable<TutorNavigation["renderMemoryUpdate"]> = (changes) => (
  <MemoryUpdated changes={changes} className="mt-2" onUndo={undoMemoryChangesAction} />
);

/** Visitors and guests see the sign-up prompt: the tutor isn't part of a guest's allowance. */
export function useTutorConfig({
  appLinks,
  asksWhy,
  buddy,
  canAsk,
  cards = null,
  lessonWords,
  suggestions = lessonWords?.suggestions,
}: {
  appLinks?: TutorNavigation["appLinks"];
  asksWhy?: boolean;
  buddy: LessonTutorConfig["buddy"];
  canAsk: boolean;
  cards?: LearnerTutorCards | null;
  lessonWords?: LessonTutorWords;
  suggestions?: LessonTutorConfig["suggestions"];
}): LessonTutorConfig {
  const { upgradeHref } = useLearnerSite();
  const loginHref = useSignUpHref();

  return useMemo(
    () => ({
      buddy,
      canAsk,
      connection: {
        get apiUrl() {
          return getBrowserApiUrl();
        },
        getHeaders: getWorkflowAuthHeaders,
      },
      navigation: {
        appLinks,
        ...cards,
        linkComponent: Link,
        loginHref,
        renderMemoryUpdate,
        subscriptionHref: upgradeHref,
      },
      prompts: lessonWords && {
        walkThrough: lessonWords.walkThrough,
        why: asksWhy ? lessonWords.why : undefined,
      },
      suggestions,
    }),
    [appLinks, asksWhy, buddy, canAsk, cards, lessonWords, loginHref, suggestions, upgradeHref],
  );
}
