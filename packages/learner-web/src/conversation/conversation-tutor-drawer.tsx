"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { CallTutorDrawer } from "@zoonk/player/questions/call-tutor-drawer";
import { type TutorViewer } from "../components/learn/learner-ask-tutor";
import { useTutorConfig } from "../lib/learn/tutor-config";
import { useTutorCards } from "../lib/learn/use-tutor-cards";

export function ConversationTutorDrawer({
  call,
  openRequest,
  viewer,
}: {
  call: LanguageConversationView;
  openRequest: number;
  viewer: Omit<TutorViewer, "goalId">;
}) {
  const cards = useTutorCards(call.goalId);
  const tutor = useTutorConfig({ ...viewer, cards });

  return <CallTutorDrawer call={call} openRequest={openRequest} tutor={tutor} />;
}
