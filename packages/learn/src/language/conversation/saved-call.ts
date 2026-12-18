"use client";

import {
  type CompletedLanguageConversation,
  type LanguageConversationView,
} from "@zoonk/core/language/conversations/conversation-contract";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useEffect } from "react";

/**
 * A call started from the call page runs there while the address already names its conversation,
 * so the refresh after saving opens the conversation page's own screen. The call's completion,
 * with what it earned, is handed to that screen here.
 */
const savedCalls = new Map<string, CompletedLanguageConversation>();

export function holdSavedCall(saved: CompletedLanguageConversation): void {
  savedCalls.set(saved.id, saved);
}

/**
 * The call's view to start from: the completion another screen saved for it, taken once, or the
 * call as read, which tells no story: a call opened after it ended told its story then.
 */
export function useSavedCall(conversation: LanguageConversationView): {
  held: boolean;
  view: CompletedLanguageConversation;
} {
  const held = useFirstValue(savedCalls.get(conversation.id));

  useEffect(() => {
    savedCalls.delete(conversation.id);
  }, [conversation.id]);

  return {
    held: held !== undefined,
    view: held ?? {
      ...conversation,
      ceremony: null,
      certificates: [],
      finishedBlock: null,
      missionMoment: null,
      onboardingMissions: null,
      reached: NOTHING_REACHED,
      stageWon: null,
    },
  };
}
