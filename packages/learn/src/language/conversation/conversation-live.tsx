"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useTaskAsideShown } from "../../_components/task-header";
import { type CallEnding } from "../../live-call/call-foot";
import { LiveCallScreen } from "../../live-call/live-call-screen";
import { type LiveCall } from "../../live-call/use-live-call";
import { useTaskRoleNoun } from "../exam-speaking/exam-speaking-labels";
import { CallGoalsSheet, CallObjectives, countMetGoals } from "./call-objectives";
import { Phrases, PhrasesSheet } from "./call-phrases";
import { PartCount } from "./part-count";
import { SavingLine } from "./saving-line";

function getNextGoal(conversation: LanguageConversationView, metLabels: string[]) {
  if (conversation.examTask) {
    return null;
  }

  const next = conversation.objectives?.find((objective) => !metLabels.includes(objective.label));
  return next?.description ?? null;
}

export function ConversationLive({
  call,
  conversation,
  ending = null,
  grading,
  metLabels,
  onEnd,
}: {
  call: LiveCall;
  conversation: LanguageConversationView;
  ending?: CallEnding | null;
  grading: boolean;
  metLabels: string[];
  onEnd: () => void;
}) {
  const t = useExtracted();
  const roleNoun = useTaskRoleNoun();
  const { character, examTask, objectives } = conversation;
  const test = objectives !== undefined;
  const asideShown = useTaskAsideShown() && test;
  const [phrasesOpen, setPhrasesOpen] = useState(false);
  const goalsTitle = examTask ? t("Your task") : t("Call goals");

  const goalsMet = test && (
    <PartCount done={countMetGoals(conversation, metLabels)} total={objectives.length} />
  );

  return (
    <LiveCallScreen
      above={
        test &&
        !asideShown && (
          <CallGoalsSheet
            conversation={conversation}
            goalsMet={goalsMet}
            goalsTitle={goalsTitle}
            met={metLabels}
          />
        )
      }
      aside={
        test
          ? {
              children: (
                <>
                  <CallObjectives conversation={conversation} met={metLabels} titled={false} />
                  {phrasesOpen && <Phrases conversation={conversation} />}
                </>
              ),
              label: t("Call goals and phrases"),
              meta: examTask ? undefined : goalsMet,
              title: examTask ? undefined : goalsTitle,
            }
          : undefined
      }
      call={call}
      character={{
        detail: examTask ? roleNoun(examTask.task.role) : character.role,
        name: character.name,
        place: examTask ? undefined : character.place,
      }}
      ending={ending}
      helpPopup={asideShown ? undefined : "dialog"}
      language={conversation.targetLanguage}
      onEnd={onEnd}
      onHelp={() => setPhrasesOpen(true)}
      readingScript={conversation.readingScript}
      saving={<SavingLine grading={grading} />}
      timedMinutes={test ? conversation.minutes : null}
      tip={getNextGoal(conversation, metLabels)}
      title={conversation.title}
    >
      {!asideShown && (
        <PhrasesSheet
          conversation={conversation}
          onOpenChange={setPhrasesOpen}
          open={phrasesOpen}
        />
      )}
    </LiveCallScreen>
  );
}
