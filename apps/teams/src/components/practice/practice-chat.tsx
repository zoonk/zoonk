"use client";

import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { getFirstName } from "@zoonk/utils/first-name";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { HEADER_FACE, underBar } from "./face-header";
import { HintButton, HintLine, useHint } from "./hint";
import { MessageField } from "./message-field";
import { MoodFace } from "./mood-face";
import { TALK_BAR_CLASS, TheirWords, YourWords } from "./practice-parts";
import { usePracticeChat } from "./use-practice-chat";

function Typing({ name }: { name: string }) {
  const t = useExtracted();

  return (
    <span
      className="bg-muted text-muted-foreground flex h-10 items-center gap-1 self-start rounded-2xl px-4"
      role="status"
    >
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
  const { ask, forget, hint, isAsking } = useHint({ company, name, runId });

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
              description: "[own-test] A button. Opens how a practice went, once it ended.",
              message: "See how it went",
            })}
          </TaskMainButton>
        ) : (
          <MessageField
            canSend={chat.status === "idle"}
            isWaiting={chat.status === "waiting"}
            label={t("Your answer")}
            onSend={(text) => {
              forget();
              void chat.say(text);
            }}
          >
            {!practice.isHard && <HintButton isBusy={isAsking} onAsk={ask} />}
          </MessageField>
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
      under={underBar(
        <>
          <MoodFace mood={chat.mood} person={practice.person} size={HEADER_FACE} />
          <h1 className="text-sm font-semibold">{name}</h1>
        </>,
      )}
    >
      <div className="flex flex-col gap-2.5" role="log">
        {chat.lines.map(({ key, side, words }) =>
          side === "person" ? (
            <YourWords key={key}>{words}</YourWords>
          ) : (
            <TheirWords key={key} words={words} />
          ),
        )}
        {chat.answer !== "" && <TheirWords words={chat.answer} />}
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
            <p className="text-muted-foreground pt-2 text-center text-sm">
              {t("{name} left the chat", { name })}
            </p>
          )}
        </StatusRegion>
        <div ref={end} />
      </div>
    </TaskFrame>
  );
}
