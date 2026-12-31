"use client";

import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type HandIn as Task } from "@zoonk/core/schools/work/see-hand-in";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { type Ref, useState, useTransition } from "react";
import { AddPage } from "../writing/add-page";
import { PageNote } from "../writing/page-note";
import { ReadFor } from "../writing/read-for";
import { TextsFirst } from "../writing/text-first";
import { TextReply } from "../writing/text-reply";
import { usePhotoText } from "../writing/use-photo-text";
import { AddWorkFile } from "./add-work-file";
import { TeacherWords } from "./teacher-words";
import { useDraft } from "./use-draft";
import { type WorkUploads, useWorkFiles } from "./use-work-files";
import { WorkFiles, WorkTiles } from "./work-files";

const MAX_TEXT = 20_000;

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

function WrittenAnswer({
  box,
  isOpen,
  onChange,
  onPaste,
  text,
}: {
  box: Ref<HTMLTextAreaElement>;
  isOpen: boolean;
  onChange: (text: string) => void;
  /** With the words that came from the clipboard. */
  onPaste: (words: string) => void;
  text: string;
}) {
  const t = useExtracted();

  if (!isOpen) {
    return (
      text && (
        <p className="max-w-column text-base leading-7 wrap-anywhere whitespace-pre-line">{text}</p>
      )
    );
  }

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

function Reply({ reply }: { reply: NonNullable<Task["reply"]> }) {
  const t = useExtracted();

  return (
    <>
      {reply.words && (
        <TeacherWords from={reply.from} label={t("Your teacher wrote")}>
          {reply.words}
        </TeacherWords>
      )}
      {reply.points.length > 0 && <TextReply reply={reply} />}
    </>
  );
}

/** Once it's checked point by point, the reply already shows the text. */
function isShownInReply({ reply, state }: Task): boolean {
  return state === "checked" && reply !== null && reply.points.length > 0;
}

function Files({
  files,
  isOpen,
  onRemove,
  uploads,
  task: { accepts, readFor },
  workId,
}: {
  files: Task["files"];
  isOpen: boolean;
  onRemove: (name: string) => void;
  uploads: WorkUploads;
  task: Task;
  workId: string | null;
}) {
  const t = useExtracted();
  const canAdd = isOpen && accepts.some((way) => way !== "text");

  // For a text a photo is the other way to write it, so it stays small until there is one.
  if (canAdd && readFor && files.length === 0 && uploads.unsent.length === 0) {
    return (
      <AddPage
        isBusy={uploads.pending > 0}
        label={t({
          description: "[button] A student wrote on paper and takes a photo of the page.",
          message: "Photo of my page",
        })}
        onPick={uploads.add}
      />
    );
  }

  return (
    (files.length > 0 || canAdd) && (
      <WorkTiles>
        {workId && (
          <WorkFiles files={files} onRemove={isOpen ? onRemove : undefined} workId={workId} />
        )}
        {canAdd && <AddWorkFile accepts={accepts} uploads={uploads} />}
      </WorkTiles>
    )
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

/** Something to hand in: what was asked, what they've put in, and the teacher's words when they come. */
export function HandIn({ assignmentId, task: opened }: { assignmentId: string; task: Task }) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [task, setTask] = useState(opened);
  const [isSending, startSending] = useTransition();
  const { files, state, workId } = task;
  const asksText = task.accepts.includes("text");
  // A page of writing becomes words they can correct. Any other photo is only a photo.
  const isText = task.readFor !== null;
  const change = (now: Partial<Task>) => setTask((before) => ({ ...before, ...now }));
  const isOpen = state === "open" && task.isYearOpen;
  const draft = useDraft({ assignmentId, onHandedIn: setTask, opened: opened.text });
  const { isEnough, isReading, readPage, wasRead } = usePhotoText(draft.add);

  const uploads = useWorkFiles({
    assignmentId,
    onAdded: (added) => {
      change({ files: added.files, workId: added.workId });

      if (isText) {
        void readPage({ files: added.files, workId: added.workId });
      }
    },
  });

  const remove = (name: string) =>
    startSending(async () => {
      const { data: answer } = await safeAsync(() =>
        changeOwnWork("removeWorkFile", { assignmentId, name }),
      );

      if (answer?.status === "ready") {
        change({ files: answer.data.files });
      } else {
        failed();
      }
    });

  const handIn = () =>
    startSending(async () => {
      const { data: done } = await safeAsync(() => draft.handIn({ asksText }));

      if (done?.status === "handedIn") {
        change({ state: "handedIn", text: done.text, workId: done.workId });
      } else if (done?.status !== "shown") {
        failed();
      }
    });

  const takeBack = (handedIn: string) =>
    startSending(async () => {
      const { data: answer } = await safeAsync(() =>
        changeOwnWork("takeBackHandIn", { workId: handedIn }),
      );

      if (answer?.status === "ready") {
        change({ state: "open" });
        // Words typed here that never got there, since another device handed it in first.
        void draft.save();
      } else if (answer?.status === "refused") {
        showErrorToast(t("Your teacher has read it already"));
      } else {
        failed();
      }
    });

  const isEmpty = !draft.text.trim() && files.length === 0;

  return (
    <>
      {task.reply && state !== "handedIn" && <Reply reply={task.reply} />}
      {task.prompt && (
        <p className="max-w-column text-base leading-7 wrap-anywhere whitespace-pre-line">
          {task.prompt}
        </p>
      )}
      <TextsFirst isOpen={isOpen && opened.text === ""} texts={task.texts} />
      {isOpen && <ReadFor points={task.readFor ?? []} />}
      {state === "handedIn" && <WithTeacher />}

      {asksText && !isShownInReply(task) && (
        <WrittenAnswer
          box={draft.box}
          isOpen={isOpen}
          onChange={draft.write}
          onPaste={draft.notePaste}
          text={isOpen ? draft.text : task.text}
        />
      )}
      {isOpen && <PageNote isEnough={isEnough} isReading={isReading} wasRead={wasRead} />}

      <Files
        files={files}
        isOpen={isOpen}
        onRemove={remove}
        uploads={uploads}
        task={task}
        workId={workId}
      />
      {isOpen && (
        <BottomBar>
          <EnterButton
            busy={isSending}
            disabled={isEmpty || uploads.pending > 0 || uploads.unsent.length > 0 || isReading}
            onClick={handIn}
          >
            {t("Hand it in")}
          </EnterButton>
        </BottomBar>
      )}
      {state === "handedIn" && workId && (
        <HandedInBar isSending={isSending} onTakeBack={() => takeBack(workId)} />
      )}
    </>
  );
}
