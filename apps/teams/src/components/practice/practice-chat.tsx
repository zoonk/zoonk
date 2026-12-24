"use client";

import { getFirstName } from "@/lib/first-name";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { HintButton, HintLine, useChatHint } from "./chat-hint";
import { OtherWords, TALK_BAR_CLASS } from "./practice-parts";
import { usePracticeChat } from "./use-practice-chat";

const MAX_CHARACTERS = 1000;

function Composer({
  canSend: isOpen,
  help,
  isWaiting,
  onSend,
}: {
  canSend: boolean;
  help: React.ReactNode;
  isWaiting: boolean;
  onSend: (text: string) => void;
}) {
  const t = useExtracted();
  const [text, setText] = useState("");
  const canSend = text.trim() !== "" && isOpen;

  function send() {
    if (canSend) {
      onSend(text.trim());
      setText("");
    }
  }

  return (
    <form
      className={cn("flex items-end gap-1", TALK_BAR_CLASS)}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {help}
      <div className="relative min-w-0 flex-1">
        <Textarea
          aria-label={t("Your answer")}
          autoFocus
          className="max-h-40 min-h-12 rounded-xl py-3 pr-13"
          enterKeyHint="send"
          maxLength={MAX_CHARACTERS}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send();
            }
          }}
          placeholder={t("Your answer")}
          rows={1}
          value={text}
        />
        <Button
          aria-label={t("Send")}
          busy={isWaiting}
          className="absolute right-1.5 bottom-1.5"
          disabled={!canSend && !isWaiting}
          icon={<SendIcon />}
          size="icon"
          type="submit"
        />
      </div>
    </form>
  );
}

function Typing({ name }: { name: string }) {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground flex h-7 items-center gap-1 self-start" role="status">
      <span className="sr-only">
        {t({
          description:
            "For screen readers, in a practice by chat. {name} is the invented person somebody practices with, such as Diane.",
          message: "{name} is typing",
          values: { name },
        })}
      </span>
      {[0, 1, 2].map((dot) => (
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-current motion-safe:animate-pulse"
          key={dot}
          style={{ animationDelay: `${dot * 160}ms` }}
        />
      ))}
    </span>
  );
}

/** Somebody who wants something, by message. Our rules hear every line before they answer. */
export function PracticeChat({
  company,
  exitHref,
  isEnding,
  onEnd,
  practice,
  runId,
}: {
  /** Its address, or where a visitor practices. */
  company: string;
  exitHref: string;
  isEnding: boolean;
  onEnd: () => void;
  practice: SeenPractice;
  runId: string;
}) {
  const t = useExtracted();
  const chat = usePracticeChat({ company, onDanger: onEnd, practice, runId });
  const end = useRef<HTMLDivElement>(null);
  const name = getFirstName(practice.person.name);
  const { ask, forget, hint, isAsking } = useChatHint({ company, name, runId });

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  });

  const isOver = chat.status === "over";
  const hasSaid = chat.lines.some(({ side }) => side === "person");

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        isOver ? (
          <TaskMainButton busy={isEnding} onClick={onEnd}>
            {t({
              description: "A button. Opens how a practice went, once it ended.",
              message: "See how it went",
            })}
          </TaskMainButton>
        ) : (
          <Composer
            canSend={chat.status === "idle"}
            help={!practice.isHard && <HintButton isBusy={isAsking} onAsk={ask} />}
            isWaiting={chat.status === "waiting"}
            onSend={(text) => {
              forget();
              void chat.say(text);
            }}
          />
        )
      }
      footerNote={
        hint &&
        !isOver && (
          <div className={TALK_BAR_CLASS}>
            <HintLine hint={hint} />
          </div>
        )
      }
      headerEnd={
        hasSaid &&
        !isOver && (
          <Button busy={isEnding} edge="end" onClick={onEnd} size="sm" variant="ghost">
            {t({ description: "A button. Ends a practice by chat.", message: "End" })}
          </Button>
        )
      }
      headerTitle={practice.person.name}
    >
      <h1 className="sr-only">{practice.title}</h1>
      <div className="flex flex-col gap-4" role="log">
        {chat.lines.map(({ key, side, words }) =>
          side === "person" ? (
            <LearnerBubble key={key}>{words}</LearnerBubble>
          ) : (
            <OtherWords key={key} words={words} />
          ),
        )}
        {chat.answer !== "" && <OtherWords words={chat.answer} />}
        {chat.status === "waiting" && chat.answer === "" && <Typing name={name} />}
        {chat.status === "failed" && (
          <span className="flex items-center gap-2 self-end text-sm">
            <span className="text-muted-foreground">
              {t({
                description: "Under a message that didn't leave, beside a button to try again.",
                message: "Not sent",
              })}
            </span>
            <Button
              icon={<RotateCcwIcon aria-hidden="true" />}
              onClick={() => void chat.retry()}
              size="sm"
              variant="outline"
            >
              {t("Try again")}
            </Button>
          </span>
        )}
        <StatusRegion>
          {isOver && (
            <p className="text-muted-foreground text-center text-sm">
              {t("{name} left the chat", { name })}
            </p>
          )}
        </StatusRegion>
        <div ref={end} />
      </div>
    </TaskFrame>
  );
}
