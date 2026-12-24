"use client";

import { type WithReason, useReason } from "@/components/reason/reason-provider";
import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint } from "@zoonk/core/schools/writing/writing-points";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { safeAsync } from "@zoonk/utils/error";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useOpenPoint } from "../writing/use-open-point";
import { WritingToRead } from "../writing/writing-to-read";
import { checkAnswerAction, checkWorkAction } from "./work-actions";
import { WorkFiles, WorkTiles } from "./work-files";

const MAX_WORDS = 2000;

type Item = ToCheck["items"][number];
type Said = { again: boolean; points: DecidedPoint[]; words: string };

function getDraft(item: Item | undefined): Omit<Said, "again"> {
  return item?.writing
    ? { points: item.writing.points, words: item.writing.note }
    : { points: [], words: item?.reply ?? "" };
}

async function save(
  { answer, workId }: Item,
  { said, withReason }: { said: Said | null; withReason: WithReason },
): Promise<boolean> {
  if (answer) {
    const verdict = said?.again ? "wrong" : "right";

    const { status } = await withReason((why) =>
      checkAnswerAction({
        answerId: answer.id,
        verdict: said ? verdict : "waiting",
        why,
        words: said?.words ?? "",
        workId,
      }),
    );

    return status === "ready";
  }

  const result = said?.again ? "again" : "done";

  return checkWorkAction({
    ...(said && said.points.length > 0 && { points: said.points }),
    result: said ? result : "unchecked",
    words: said?.words ?? "",
    workId,
  });
}

function getKey({ answer, workId }: Item): string {
  return answer?.id ?? workId;
}

function ItemWords({
  item,
  photos,
  prompt,
}: {
  item: Item;
  photos: React.ReactNode;
  prompt: string | null;
}) {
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
      {photos}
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

type Back = { href: string; label: string };

function AllChecked({ actions, back }: { actions: React.ReactNode; back: Back }) {
  const t = useExtracted();

  return (
    <PlaceChildPage
      actions={actions}
      back={back}
      bar={
        <BottomBar>
          <EnterLink href={back.href}>
            {t({ description: "[button] Leaves a screen where nothing is left.", message: "Done" })}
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

/**
 * One at a time, all the answers to one question together. The next comes at once and each is saved behind
 * it, so reading thirty never waits. The last one can be taken back.
 */
export function CheckWork({
  back,
  toCheck: { items, prompt, rubric, timeZone },
}: {
  back: Back;
  toCheck: ToCheck;
}) {
  const t = useExtracted();
  // What there was to read when the page opened, whatever is saved since.
  const queue = useFirstValue(items);
  const [index, setIndex] = useState(0);
  // What they already changed, so going back to one shows it as they left it.
  const [drafts, setDrafts] = useState(new Map<string, Omit<Said, "again">>());
  const item = queue[index];
  const total = queue.length;
  const draft = (item && drafts.get(getKey(item))) ?? getDraft(item);
  const { points, words } = draft;

  const change = (next: Partial<typeof draft>) =>
    item && setDrafts(new Map(drafts).set(getKey(item), { ...draft, ...next }));

  const withReason = useReason();
  const open = useOpenPoint({ points, textId: item ? getKey(item) : "" });

  const send = async (read: Item, said: Said | null, at: number) => {
    const { data: isSaved } = await safeAsync(() => save(read, { said, withReason }));

    if (!isSaved) {
      showErrorToast(
        t({
          description: "A teacher's answer about a student's work didn't get through.",
          message: "{name} wasn’t saved. Check it again.",
          values: { name: read.name.short },
        }),
      );

      setIndex(at);
    }
  };

  const say = (again: boolean) => {
    // A text is graded on every point, or only written about.
    if (item && !open.askForMissing()) {
      void send(item, { again, points, words: words.trim() }, index);
      setIndex(index + 1);
      globalThis.scrollTo({ top: 0 });
    }
  };

  const undo = () => {
    const before = queue[index - 1];

    if (before) {
      setIndex(index - 1);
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
    return <AllChecked actions={undoButton} back={back} />;
  }

  const { answer, files, name, text, workId, writing } = item;

  const reply = (
    <Textarea
      aria-label={t("Words for {name}", { name: name.short })}
      className="max-w-column min-h-20"
      maxLength={MAX_WORDS}
      onChange={(event) => change({ words: event.target.value })}
      placeholder={t("Say something to {name}", { name: name.short })}
      value={words}
    />
  );

  const photos = files.length > 0 && (
    <WorkTiles>
      <WorkFiles files={files} workId={workId} />
    </WorkTiles>
  );

  const done = writing
    ? t({
        description: "[button] Sends a teacher's words about a text to the student who wrote it.",
        message: "Send to {name}",
        values: { name: name.short },
      })
    : t({ description: "[button] A student's work is done.", message: "It’s done" });

  return (
    <PlaceChildPage
      actions={undoButton}
      back={back}
      bar={
        <BottomBar>
          <BottomBarActions>
            <Button onClick={() => say(true)} size="xl" variant="outline">
              {answer
                ? t({
                    description: "[work-status] A student's answer isn't right yet.",
                    id: "workNotYet",
                    message: "Not yet",
                  })
                : t("Another try")}
            </Button>
            <EnterButton onClick={() => say(false)}>
              {answer
                ? t({ description: "[button] A student's answer is right.", message: "Right" })
                : done}
            </EnterButton>
          </BottomBarActions>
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
      title={name.full}
    >
      {writing ? (
        <WritingToRead
          files={photos}
          key={getKey(item)}
          onChange={(next) => change({ points: next })}
          open={open}
          points={points}
          rubric={rubric}
          text={text}
          timeZone={timeZone}
          writing={writing}
        >
          {reply}
        </WritingToRead>
      ) : (
        <div className="flex flex-1 flex-col gap-7" key={getKey(item)}>
          <ItemWords item={item} photos={photos} prompt={prompt} />
          {reply}
        </div>
      )}
    </PlaceChildPage>
  );
}
