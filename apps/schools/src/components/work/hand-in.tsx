"use client";

import { type HandIn as Task } from "@zoonk/core/schools/work/see-hand-in";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type Ref, useState } from "react";
import { flushSync } from "react-dom";
import { HearWords } from "../safety/hear-words";
import { useOwnStudent } from "../student-app/own-student";
import { isYoung } from "../student-app/student-ages";
import { PageNote } from "../writing/page-note";
import { ReadFor } from "../writing/read-for";
import { TextsFirst } from "../writing/text-first";
import { TextReply } from "../writing/text-reply";
import { usePhotoText } from "../writing/use-photo-text";
import { isAllInName } from "./name-own-work";
import { SendingFiles } from "./sending-files";
import { TeacherWords } from "./teacher-words";
import { useDraft } from "./use-draft";
import { useHandIn } from "./use-hand-in";
import { useWorkFiles } from "./use-work-files";
import { WaysToHandIn } from "./ways-to-hand-in";
import { WorkFiles, WorkTiles } from "./work-files";

const MAX_TEXT = 20_000;

/** What the teacher asked for, quiet once it's in. */
function Asked({ isOpen, prompt, title }: { isOpen: boolean; prompt: string; title: string }) {
  const isHeard = isYoung(useOwnStudent()?.age ?? null);

  if (!isHeard && isAllInName({ name: title, prompt })) {
    return null;
  }

  return (
    <div className="max-w-column flex items-start gap-4">
      <p
        className={cn(
          "min-w-0 flex-1 wrap-anywhere whitespace-pre-line",
          isOpen ? "text-base leading-7" : "text-muted-foreground text-sm leading-6",
        )}
      >
        {prompt}
      </p>
      {isHeard && <HearWords words={[prompt]} />}
    </div>
  );
}

function WithTeacher() {
  const t = useExtracted();

  return (
    <p className="flex items-center gap-2.5 text-base font-medium" role="status">
      <DoneMark className="size-5" />
      {t({
        description: "A student handed something in and their teacher has it now.",
        message: "Your teacher has it",
      })}
    </p>
  );
}

function WritingBox({
  box,
  onChange,
  onPaste,
  text,
}: {
  box: Ref<HTMLTextAreaElement>;
  onChange: (text: string) => void;
  /** With the words that came from the clipboard. */
  onPaste: (words: string) => void;
  text: string;
}) {
  const t = useExtracted();

  return (
    <Textarea
      aria-label={t("Your answer")}
      className="max-w-column min-h-48 text-base leading-7"
      maxLength={MAX_TEXT}
      onChange={(event) => onChange(event.target.value)}
      onPaste={(event) => onPaste(event.clipboardData.getData("text"))}
      placeholder={t("Write here")}
      ref={box}
      value={text}
    />
  );
}

function Reply(shown: React.ComponentProps<typeof TextReply>) {
  const { reply } = shown;
  const t = useExtracted();

  return (
    <>
      {reply.words && (
        <TeacherWords from={reply.from} label={t("Your teacher wrote")}>
          {reply.words}
        </TeacherWords>
      )}
      {reply.points.length > 0 && <TextReply {...shown} />}
    </>
  );
}

function HandedInBar({ isSending, onTakeBack }: { isSending: boolean; onTakeBack: () => void }) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <Button busy={isSending} onClick={onTakeBack} size="xl" variant="outline">
          {t({
            description: "Takes back something already handed in, to change it.",
            message: "Change it",
          })}
        </Button>
        <EnterLink href="/today">{t("Today")}</EnterLink>
      </BottomBarActions>
    </BottomBar>
  );
}

/** The box, the photos and the ways to add one, until it's in. */
function Answering({
  assignmentId,
  draft,
  isSending,
  onChange,
  onHandIn,
  onRemove,
  task: { accepts, files, readFor, text, workId },
}: {
  assignmentId: string;
  draft: ReturnType<typeof useDraft>;
  isSending: boolean;
  onChange: (now: Partial<Task>) => void;
  onHandIn: () => void;
  onRemove: (name: string) => void;
  task: Task;
}) {
  const t = useExtracted();
  const asksText = accepts.includes("text");
  // A page of writing becomes words they can correct. Any other photo is only a photo.
  const isText = readFor !== null;
  const photoText = usePhotoText(draft.add);
  const [isWriting, setIsWriting] = useState(isText || accepts.length === 1 || text !== "");
  const hasBox = asksText && (isWriting || draft.text !== "");

  const uploads = useWorkFiles({
    assignmentId,
    onAdded: (added) => {
      onChange({ files: added.files, workId: added.workId });

      if (isText) {
        void photoText.readPage({ files: added.files, workId: added.workId });
      }
    },
  });

  const write = () => {
    // Before the press ends, or a phone keeps its keyboard closed.
    flushSync(() => setIsWriting(true));
    draft.goOn();
  };

  const isArriving = uploads.pending > 0 || uploads.unsent.length > 0;
  const isEmpty = !draft.text.trim() && files.length === 0;

  return (
    <>
      <ReadFor points={readFor ?? []} />
      {hasBox && (
        <WritingBox
          box={draft.box}
          onChange={draft.write}
          onPaste={draft.notePaste}
          text={draft.text}
        />
      )}
      <PageNote {...photoText} />
      {(files.length > 0 || isArriving) && (
        <WorkTiles>
          {workId && <WorkFiles files={files} onRemove={onRemove} workId={workId} />}
          <SendingFiles uploads={uploads} />
        </WorkTiles>
      )}
      {accepts.some((way) => way !== "text") && (
        <WaysToHandIn
          accepts={accepts}
          onPick={uploads.add}
          onWrite={asksText && !hasBox ? write : undefined}
        />
      )}
      <BottomBar>
        <EnterButton
          busy={isSending}
          disabled={isEmpty || isArriving || photoText.isReading}
          onClick={onHandIn}
        >
          {t("Hand it in")}
        </EnterButton>
      </BottomBar>
    </>
  );
}

/** What they handed in, to look at. */
function Answered({ task: { files, reply, state, text, workId } }: { task: Task }) {
  // Read point by point, the reply already shows the text.
  const isShownInReply = state !== "handedIn" && reply !== null && reply.points.length > 0;

  return (
    <>
      {text && !isShownInReply && (
        <p className="max-w-column text-base leading-7 wrap-anywhere whitespace-pre-line">{text}</p>
      )}
      {files.length > 0 && workId && (
        <WorkTiles>
          <WorkFiles files={files} workId={workId} />
        </WorkTiles>
      )}
      {state === "handedIn" && <WithTeacher />}
    </>
  );
}

/** Something to hand in: what was asked, what they've put in, and the teacher's words when they come. */
export function HandIn({ assignmentId, task: opened }: { assignmentId: string; task: Task }) {
  const t = useExtracted();
  const [task, setTask] = useState(opened);
  // What the teacher wrote is read first, and another go is a press of its own.
  const [isReading, setIsReading] = useState(opened.reply?.again === true);
  const { prompt, reply, state, texts, title } = task;
  const mayChange = state === "open" && task.isYearOpen;
  const isOpen = mayChange && !isReading;
  // Read point by point, the question is over what they wrote, after what their teacher said of it.
  const isAskedInReply =
    !isOpen && state !== "handedIn" && reply !== null && reply.points.length > 0;

  const draft = useDraft({ assignmentId, onHandedIn: setTask, opened: opened.text });
  const change = (now: Partial<Task>) => setTask((before) => ({ ...before, ...now }));

  const { handIn, isSending, remove, takeBack } = useHandIn({
    assignmentId,
    draft,
    onChange: change,
    onOpened: () => setIsReading(false),
    task,
  });

  const tryAgain = () => {
    flushSync(() => setIsReading(false));
    draft.goOn();
  };

  return (
    <>
      {reply && state !== "handedIn" && (
        <Reply isInBox={isOpen} prompt={isAskedInReply ? prompt : undefined} reply={reply} />
      )}
      {prompt && !isAskedInReply && <Asked isOpen={isOpen} prompt={prompt} title={title} />}
      <TextsFirst isOpen={isOpen && opened.text === ""} texts={texts} />
      {isOpen ? (
        <Answering
          assignmentId={assignmentId}
          draft={draft}
          isSending={isSending}
          onChange={change}
          onHandIn={handIn}
          onRemove={remove}
          task={task}
        />
      ) : (
        <Answered task={task} />
      )}
      {mayChange && isReading && (
        <BottomBar>
          <EnterButton onClick={tryAgain}>{t("Try again")}</EnterButton>
        </BottomBar>
      )}
      {state === "handedIn" && <HandedInBar isSending={isSending} onTakeBack={takeBack} />}
    </>
  );
}
