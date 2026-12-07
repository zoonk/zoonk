"use client";

import { type TutorViewer } from "@/components/learn/main-ask-tutor";
import { useRouter } from "@/i18n/navigation";
import { useOpenLanguageConversation } from "@/lib/language/use-start-language-conversation";
import { learnerStaying } from "@/lib/learner/learner-store";
import { runWhenIdle } from "@/lib/run-when-idle";
import {
  type CheckpointChallenge,
  type LanguageConversationIntro,
} from "@zoonk/core/language/conversations/checkpoint-call-contract";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { CheckpointCallPreparing } from "@zoonk/learn/language/conversation/checkpoint-call-preparing";
import { CheckpointCallIntro } from "@zoonk/learn/language/conversation/conversation-intro";
import { type TappedCallAudio } from "@zoonk/learn/language/conversation/conversation-screen";
import { useEffect, useRef, useState, useTransition } from "react";
import { type ConversationClient } from "../../conversation/[conversationId]/conversation-client";
import { startCheckpointCallAction } from "./checkpoint-call-actions";

/** Out of the intro's first load: it loads once the intro is idle, or with Start's tap. */
function loadConversationClient() {
  return import("../../conversation/[conversationId]/conversation-client")
    .then((mod) => mod.ConversationClient)
    .catch(() => null);
}

export function CheckpointCallPreviewClient({
  blockId,
  intro,
  tutor,
  userId,
}: {
  blockId: string;
  intro: LanguageConversationIntro;
  tutor: Omit<TutorViewer, "goalId">;
  userId: string;
}) {
  const router = useRouter();

  const [call, setCall] = useState<{
    Client: typeof ConversationClient;
    audio: TappedCallAudio;
    conversation: LanguageConversationView;
  } | null>(null);

  const [rereading, startRereading] = useTransition();
  const generation = useRef(0);
  const tappedAudio = useRef<TappedCallAudio | null>(null);

  // A start still on its way never keeps the tap's microphone once the learner leaves.
  useEffect(
    () => () => {
      generation.current += 1;
      tappedAudio.current?.release();
    },
    [],
  );

  useEffect(() => runWhenIdle(() => void loadConversationClient()), []);

  if (call) {
    return (
      <call.Client
        callAudio={call.audio}
        conversation={call.conversation}
        fromExam={false}
        fromMock={null}
        tutor={tutor}
      />
    );
  }

  return (
    <CheckpointCallIntro
      conversation={intro}
      rereading={rereading}
      onStart={async (audio) => {
        tappedAudio.current = audio;
        const mine = generation.current;
        const learnerHere = learnerStaying(userId);
        const isCurrent = async () => (await learnerHere()) && mine === generation.current;

        const client = loadConversationClient();
        const started = await startCheckpointCallAction(blockId);

        if (!(await isCurrent())) {
          return "cancelled";
        }

        if (started.status === "changed") {
          startRereading(() => router.refresh());
        }

        if (started.status !== "ready") {
          return started.status;
        }

        const Client = await client;

        if (!(await isCurrent())) {
          return "cancelled";
        }

        if (!Client) {
          return "failed";
        }

        setCall({ Client, audio, conversation: started.conversation });
        return "ready";
      }}
    />
  );
}

export function CheckpointCallClient({
  blockId,
  challenge,
  unitTitle,
}: {
  blockId: string;
  challenge: CheckpointChallenge;
  unitTitle: string;
}) {
  const startConversation = useOpenLanguageConversation();

  return (
    <CheckpointCallPreparing
      challenge={challenge}
      exitHref="/today"
      onStart={() => startConversation({ blockId, kind: "checkpoint" })}
      unitTitle={unitTitle}
    />
  );
}
