"use client";

import { type LanguageConversationIntro } from "@zoonk/core/language/conversations/checkpoint-call-contract";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { Eyebrow } from "../../_components/eyebrow";
import { PageSectionTitle } from "../../_components/page";
import { SubscribeMainAction } from "../../_components/subscribe-gate";
import { TaskAsideContent } from "../../_components/task-layout";
import { useFormatDuration } from "../../_utils/time-format";
import { CallIntroFooter } from "../../live-call/call-intro-footer";
import { CharacterRow } from "../../live-call/character-row";
import { type CallAudio } from "../../live-call/use-call-microphone";
import { TaskFrame } from "../../shell/task-frame";
import { type MicrophoneProblem } from "../../speech/use-voice-recorder";
import { ChecklistRow, ChecklistRows } from "../checklist-rows";
import { ExamTaskIntro } from "../exam-speaking/exam-task-intro";
import { callsCharacter } from "./calls-character";
import { CallGateNote } from "./challenge-call-gate";
import { useConversationTitle } from "./conversation-labels";

export function ConversationIntro({
  conversation,
  exitHref,
  locked = false,
  microphoneProblem = null,
  onStart,
}: {
  conversation: LanguageConversationView;
  exitHref: string;
  locked?: boolean;
  microphoneProblem?: MicrophoneProblem | null;
  onStart: (audio: CallAudio) => void;
}) {
  const { examTask } = conversation;

  const kind = conversation.planned ? "checkpoint" : conversation.kind;

  const note = <CallGateNote locked={locked} kind={kind} />;

  const footer = locked ? (
    <SubscribeMainAction />
  ) : (
    <CallIntroFooter
      callsCharacter={callsCharacter(conversation)}
      microphoneProblem={microphoneProblem}
      name={conversation.character.name}
      onStart={onStart}
      start="idle"
    />
  );

  return examTask ? (
    <ExamTaskIntro
      conversation={conversation}
      cardId={conversation.id}
      examTask={examTask}
      exitHref={exitHref}
      footer={footer}
      note={note}
    />
  ) : (
    <CallIntro conversation={conversation} exitHref={exitHref} footer={footer} note={note} />
  );
}

export function CallIntro({
  lengths,
  note,
  conversation,
  exitHref,
  footer,
  menu,
}: {
  conversation: LanguageConversationIntro & Pick<LanguageConversationView, "objectives">;
  exitHref: string;
  footer: ReactNode;
  menu?: ReactNode;
  lengths?: ReactNode;
  note: ReactNode;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const eyebrow = useConversationTitle(conversation);
  const { character } = conversation;
  const time = formatDuration(conversation.minutes);

  return (
    <TaskFrame
      aside={
        conversation.objectives ? { label: t("Call goals"), title: t("Call goals") } : undefined
      }
      exitHref={exitHref}
      footer={footer}
      headerEnd={menu}
      headerTitle={eyebrow}
    >
      <header className="flex flex-col gap-2">
        {!lengths && (
          <Eyebrow className="mb-1">
            {t("{time} · Level {level}", { level: conversation.level, time })}
          </Eyebrow>
        )}
        <h1 className="text-title text-balance">{conversation.title}</h1>
      </header>

      <CharacterRow detail={character.role} place={character.place} name={character.name} />

      <p>{conversation.situation}</p>
      {conversation.objectives && (
        <TaskAsideContent
          aria-labelledby="call-goals"
          className="flex w-full flex-col gap-1"
          role="region"
        >
          <PageSectionTitle className="with-aside:sr-only" id="call-goals">
            {t("Call goals")}
          </PageSectionTitle>
          <ChecklistRows>
            {conversation.objectives.map((objective) => (
              <ChecklistRow
                description={objective.description}
                done={false}
                key={objective.label}
                lang={conversation.targetLanguage}
              >
                {objective.label}
              </ChecklistRow>
            ))}
          </ChecklistRows>
        </TaskAsideContent>
      )}

      {lengths}
      {note}
    </TaskFrame>
  );
}
