"use client";
import { type TutorViewer } from "@/components/learn/main-ask-tutor";
import { useRouter } from "@/i18n/navigation";
import { noteAppWrite } from "@/lib/http/app-write-ledger";
import { type CallOrigin, callHref } from "@/lib/language/call-href";
import { runWhenIdle } from "@/lib/run-when-idle";
import { answerHere, stayingHere } from "@/lib/session/tap-answer";
import { type CallSource } from "@zoonk/core/language/conversations/call-page-contract";
import { type LanguageConversationIntro } from "@zoonk/core/language/conversations/checkpoint-call-contract";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { CallPreview, type Preview } from "@zoonk/learn/language/conversation/call-preview";
import { type TappedCallAudio } from "@zoonk/learn/language/conversation/conversation-screen";
import { useCallLeave } from "@zoonk/learn/language/conversation/use-call-leave";
import { useEffect, useRef, useState, useTransition } from "react";
import { type ConversationClient } from "../conversation/[conversationId]/conversation-client";
import { prepareCallAction, startCallAction } from "./call-actions";

function loadConversationClient() {
  return import("../conversation/[conversationId]/conversation-client")
    .then((mod) => mod.ConversationClient)
    .catch(() => null);
}

function getStart({
  source,
  minutes,
  previewId,
}: {
  source: CallSource;
  minutes: number;
  previewId?: string | null;
}) {
  if (source.kind === "practice") {
    return {
      chapterId: source.chapterId,
      goalId: source.goalId,
      kind: source.kind,
      minutes,
      previewId: previewId ?? undefined,
    };
  }

  if (source.kind === "personal") {
    return { goalId: source.goalId, kind: source.kind, minutes, scenarioId: source.scenarioId };
  }

  if (source.kind === "examSpeaking") {
    return { goalId: source.goalId, kind: source.kind, task: source.task };
  }

  if (source.kind === "speakingMock") {
    return { goalId: source.goalId, kind: source.kind };
  }

  return { blockId: source.blockId, kind: source.kind };
}

function matchesIntro({
  conversation,
  intro,
}: {
  conversation: LanguageConversationView;
  intro: LanguageConversationIntro | null;
}) {
  return (
    intro &&
    !conversation.result &&
    conversation.title === intro.title &&
    conversation.situation === intro.situation &&
    conversation.level === intro.level &&
    conversation.character.name === intro.character.name &&
    conversation.objectives.length === intro.objectives.length &&
    conversation.objectives.every((item, index) => item.label === intro.objectives[index]?.label)
  );
}

export function CallClient({
  from,
  page,
  source,
  tutor,
  userId,
}: {
  from?: CallOrigin;
  page: Preview;
  source: CallSource;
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
  const tapped = useRef<TappedCallAudio | null>(null);
  const generation = useRef(0);

  useCallLeave(() => {
    generation.current += 1;
    tapped.current?.release();
  });

  useEffect(() => runWhenIdle(() => void loadConversationClient()), []);

  if (call) {
    return (
      <call.Client
        callAudio={call.audio}
        conversation={call.conversation}
        from={from}
        fromMock={null}
        tutor={tutor}
      />
    );
  }

  const exitHref = from === "unit" ? `/content/units/${source.chapterId}` : `/${from ?? "today"}`;

  return (
    <CallPreview
      page={page}
      source={source}
      exitHref={exitHref}
      rereading={rereading}
      prepare={(body) => noteAppWrite(prepareCallAction(body))}
      reread={(scenarioId) =>
        startRereading(() => {
          if (scenarioId && !source.scenarioId) {
            router.replace(callHref({ from: "speaking", source: { ...source, scenarioId } }));
          } else {
            router.refresh();
          }
        })
      }
      onStart={async ({ audio, minutes }) => {
        tapped.current = audio;
        const mine = generation.current;
        const here = stayingHere(userId);
        const client = loadConversationClient();
        const request = getStart({ minutes, previewId: page.previewId, source });
        const answer = await answerHere(startCallAction(request), here);

        if (mine !== generation.current || answer === "left") {
          return { status: "cancelled" };
        }

        if (answer === "failed") {
          return { status: "failed" };
        }

        const started = answer.answer;

        if (started.status !== "ready") {
          return started;
        }

        const Client = await client;

        if (!(await here()) || mine !== generation.current || document.hidden) {
          return { status: "cancelled" };
        }

        if (!Client) {
          return { status: "failed" };
        }

        const { conversation } = started;

        if (
          (page.conversationId && page.conversationId !== conversation.id) ||
          !matchesIntro({ conversation, intro: page.intro })
        ) {
          return { status: "changed" };
        }

        setCall({ Client, audio, conversation });

        if (from) {
          const path = globalThis.location.pathname.replace(
            /\/call$/u,
            `/conversation/${conversation.id}`,
          );

          globalThis.history.replaceState(null, "", `${path}?from=${from}`);
        }

        return { status: "ready" };
      }}
    />
  );
}
