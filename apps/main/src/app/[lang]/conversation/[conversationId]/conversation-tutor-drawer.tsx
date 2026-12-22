"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { type TutorViewer } from "@zoonk/learner-web/components/learn/main-ask-tutor";
import { useTutorConfig } from "@zoonk/learner-web/lib/learn/tutor-config";
import { useTutorCards } from "@zoonk/learner-web/lib/learn/use-tutor-cards";
import { CallTutorDrawer } from "@zoonk/player/questions/call-tutor-drawer";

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
