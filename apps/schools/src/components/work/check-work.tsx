"use client";

import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { safeAsync } from "@zoonk/utils/error";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { checkAnswerAction, checkWorkAction } from "./work-actions";
import { WorkFiles, WorkTiles } from "./work-files";

const MAX_WORDS = 2000;

type Item = ToCheck["items"][number];
type Said = { again: boolean; words: string };

function save({ answer, workId }: Item, said: Said | null) {
  if (answer) {
    const verdict = said?.again ? "wrong" : "right";

    return checkAnswerAction({
      answerId: answer.id,
      verdict: said ? verdict : "waiting",
      words: said?.words ?? "",
      workId,
    });
  }

  const result = said?.again ? "again" : "done";

  return checkWorkAction({ result: said ? result : "unchecked", words: said?.words ?? "", workId });
}

function getKey({ answer, workId }: Item): string {
  return answer?.id ?? workId;
}

function ItemWords({ item, prompt }: { item: Item; prompt: string | null }) {
  const t = useExtracted();
  const asked = item.answer?.question ?? prompt;

  return (
    <>
      {asked && (
        <p className="text-muted-foreground max-w-column text-sm wrap-anywhere whitespace-pre-line">
          {asked}
        </p>
      )}
      {item.text && (
        <p className="max-w-column text-lg leading-8 wrap-anywhere whitespace-pre-line">
          {item.text}
        </p>
      )}
      {item.files.length > 0 && (
        <WorkTiles>
          <WorkFiles files={item.files} workId={item.workId} />
        </WorkTiles>
      )}
      {!item.text && item.files.length === 0 && <p className="text-base">{t("On paper")}</p>}
      {item.answer?.expected && (
        <p className="text-muted-foreground max-w-column text-sm">
          {t({
            description: "An answer the lesson would accept, for the teacher who compares.",
            message: "Such as: {answer}",
            values: { answer: item.answer.expected },
          })}
        </p>
      )}
    </>
  );
}

/**
 * One at a time, all the answers to one question together. The next comes at once and each is saved behind
 * it, so reading thirty never waits. The last one can be taken back.
 */
export function CheckWork({
  back,
  items,
  prompt,
}: {
  back: { href: string; label: string };
  items: Item[];
  prompt: string | null;
}) {
  const t = useExtracted();
  // What there was to read when the page opened, whatever is saved since.
  const queue = useFirstValue(items);
  const [index, setIndex] = useState(0);
  const [words, setWords] = useState(items[0]?.reply ?? "");
  const item = queue[index];
  const total = queue.length;

  const goTo = (next: number) => {
    setIndex(next);
    setWords(queue[next]?.reply ?? "");
  };

  const send = async (read: Item, said: Said | null, at: number) => {
    const { data: isSaved } = await safeAsync(() => save(read, said));

    if (!isSaved) {
      showErrorToast(
        t({
          description: "A teacher's answer about a student's work didn't get through.",
          message: "{name} wasn’t saved. Check it again.",
          values: { name: read.name.short },
        }),
      );

      goTo(at);
    }
  };

  const say = (again: boolean) => {
    if (item) {
      void send(item, { again, words: words.trim() }, index);
      goTo(index + 1);
    }
  };

  const undo = () => {
    const before = queue[index - 1];

    if (before) {
      goTo(index - 1);
      void send(before, null, index - 1);
    }
  };

  const undoButton = index > 0 && (
    <Button
      aria-label={t("Undo the last one")}
      icon={<Undo2Icon aria-hidden="true" />}
      onClick={undo}
      size="icon-bar"
      variant="outline"
    />
  );

  if (!item) {
    return (
      <PlaceChildPage
        actions={undoButton}
        back={back}
        bar={
          <BottomBar>
            <EnterLink href={back.href}>
              {t({
                description: "[button] Leaves a screen where nothing is left.",
                message: "Done",
              })}
            </EnterLink>
          </BottomBar>
        }
        title={
          <span className="flex items-center gap-2.5">
            <DoneMark className="size-6" />
            {t("All checked")}
          </span>
        }
      >
        {null}
      </PlaceChildPage>
    );
  }

  return (
    <PlaceChildPage
      actions={undoButton}
      back={back}
      bar={
        <BottomBar>
          <Button onClick={() => say(true)} size="xl" variant="outline">
            {item.answer
              ? t({
                  description: "[button] A student's answer isn't right yet.",
                  message: "Not yet",
                })
              : t("Another try")}
          </Button>
          <EnterButton onClick={() => say(false)}>
            {item.answer
              ? t({ description: "[button] A student's answer is right.", message: "Right" })
              : t({ description: "[button] A student's work is done.", message: "It’s done" })}
          </EnterButton>
        </BottomBar>
      }
      readout={
        total > 1 && (
          <span className="text-muted-foreground font-mono text-sm tabular-nums">
            <span aria-hidden="true">{`${index + 1}/${total}`}</span>
            <span className="sr-only">
              {t("{current, number} of {total, number}", { current: index + 1, total })}
            </span>
          </span>
        )
      }
      title={item.name.full}
    >
      <div className="flex flex-1 flex-col gap-7" key={getKey(item)}>
        <ItemWords item={item} prompt={prompt} />
        <Textarea
          aria-label={t("Words for {name}", { name: item.name.short })}
          className="max-w-column min-h-20"
          maxLength={MAX_WORDS}
          onChange={(event) => setWords(event.target.value)}
          placeholder={t("Say something to {name}", { name: item.name.short })}
          value={words}
        />
      </div>
    </PlaceChildPage>
  );
}
