"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { Button } from "@zoonk/ui/components/button";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CheckFrame, type CheckProps, WordsBack } from "./check-frame";
import { type CheckItem } from "./use-check-queue";
import { WorkFiles, WorkTiles } from "./work-files";

/** What they handed in, as large as there's room for: it's what the teacher came to read. */
export function HandedIn({ item: { files, workId } }: { item: CheckItem }) {
  return (
    files.length > 0 && (
      <WorkTiles
        className={files.length === 1 ? "max-w-none grid-cols-1 sm:grid-cols-1 lg:grid-cols-1" : ""}
      >
        <WorkFiles files={files} isWhole workId={workId} />
      </WorkTiles>
    )
  );
}

/** Something handed in whole, with no points to read it for. */
export function CheckHandIn({ prompt, ...shown }: CheckProps & { prompt: string | null }) {
  const t = useExtracted();
  const { item, queue } = shown;

  return (
    <CheckFrame
      {...shown}
      footer={
        <TaskActions>
          <Button onClick={() => queue.say(true)} size="xl" variant="outline">
            {t("Another try")}
          </Button>
          <EnterButton onClick={() => queue.say(false)}>
            {t({ description: "[button] A student's work is done.", message: "It’s done" })}
          </EnterButton>
        </TaskActions>
      }
      side={<WordsBack item={item} queue={queue} />}
      work={
        <div className="flex flex-col gap-6">
          {prompt && (
            <p className="text-muted-foreground text-sm leading-6 wrap-anywhere whitespace-pre-line">
              {prompt}
            </p>
          )}
          {item.text && (
            <p className="text-lg leading-8 wrap-anywhere whitespace-pre-line">{item.text}</p>
          )}
          <HandedIn item={item} />
          {!item.text && item.files.length === 0 && <p className="text-base">{t("On paper")}</p>}
        </div>
      }
    />
  );
}

/** One answer code couldn't read: right or not yet, which weigh the same. */
export function CheckAnswer(shown: CheckProps & { answer: NonNullable<CheckItem["answer"]> }) {
  const t = useExtracted();
  const { answer, item, queue } = shown;
  const [isWriting, setIsWriting] = useState(queue.draft.words !== "");

  useNumberKeys({ count: 2, onPick: (index) => queue.say(index === 0) });

  return (
    <CheckFrame
      {...shown}
      footer={
        <TaskActions className="*:flex-1 lg:*:flex-none">
          <Button
            className="lg:min-w-40"
            onClick={() => queue.say(true)}
            size="xl"
            variant="outline"
          >
            {t({
              description: "[work-status] A student's answer isn't right yet.",
              id: "workNotYet",
              message: "Not yet",
            })}
          </Button>
          <Button
            className="lg:min-w-40"
            onClick={() => queue.say(false)}
            size="xl"
            variant="outline"
          >
            {t({ description: "[button] A student's answer is right.", message: "Right" })}
          </Button>
        </TaskActions>
      }
      side={
        <div className="flex flex-col items-start gap-5">
          {answer.expected && (
            <p className="border-input text-muted-foreground border-s-2 ps-4 leading-7 wrap-anywhere">
              {t({
                description: "An answer the lesson would accept, for the teacher who compares.",
                message: "Such as: {answer}",
                values: { answer: answer.expected },
              })}
            </p>
          )}
          {isWriting ? (
            <WordsBack autoFocus item={item} queue={queue} />
          ) : (
            <Button edge="start" onClick={() => setIsWriting(true)} size="lg" variant="ghost">
              <PencilIcon aria-hidden="true" data-icon="inline-start" />
              {t("Write to {name}", { name: item.name.short })}
            </Button>
          )}
        </div>
      }
      work={
        <div className="flex flex-col gap-5">
          <p className="text-muted-foreground text-base leading-7 wrap-anywhere">
            {answer.question}
          </p>
          {item.text && (
            <p className="text-2xl leading-snug font-semibold tracking-tight text-pretty wrap-anywhere whitespace-pre-line">
              {item.text}
            </p>
          )}
          <HandedIn item={item} />
        </div>
      }
    />
  );
}
