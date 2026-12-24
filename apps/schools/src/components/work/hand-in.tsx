"use client";

import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type HandIn as Task } from "@zoonk/core/schools/work/see-hand-in";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useSaveOnLeave } from "@zoonk/learn/writing/use-save-on-leave";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { AddPage } from "../writing/add-page";
import { ReadFor } from "../writing/read-for";
import { TextReply } from "../writing/text-reply";
import { usePasted } from "../writing/use-pasted";
import { usePhotoText } from "../writing/use-photo-text";
import { AddWorkFile } from "./add-work-file";
import { TeacherWords } from "./teacher-words";
import { useWorkFiles } from "./use-work-files";
import { WorkFiles, WorkTiles } from "./work-files";

const MAX_TEXT = 20_000;
const DRAFT_AFTER_MS = 1200;

/** Keeps what's written a moment after they stop, so a tablet that dies loses a word at most. */
function useDraft({
  assignmentId,
  isOpen,
  onSaved,
  paste,
  saved,
  text,
}: {
  assignmentId: string;
  isOpen: boolean;
  onSaved: (text: string) => void;
  saved: string;
  paste: ReturnType<typeof usePasted>;
  text: string;
}) {
  const save = async (options?: { keepalive?: boolean }) => {
    if (!isOpen || text === saved) {
      return;
    }

    const draft = { assignmentId, pasted: paste.hasPasted(), text };
    const answer = await changeOwnWork("keepDraft", draft, options);

    if (answer?.status === "ready") {
      paste.forgetPaste();
      onSaved(text);
    }
  };

  const saveLater = useEffectEvent(save);
  useSaveOnLeave(save);

  useEffect(() => {
    if (!isOpen || text === saved) {
      return;
    }

    const timer = globalThis.setTimeout(() => void saveLater(), DRAFT_AFTER_MS);
    return () => globalThis.clearTimeout(timer);
  }, [isOpen, saved, text]);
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

function WrittenAnswer({
  isOpen,
  onChange,
  onPaste,
  text,
}: {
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
      value={text}
    />
  );
}

function Reply({ reply }: { reply: NonNullable<Task["reply"]> }) {
  const t = useExtracted();

  return (
    <>
      {reply.words && <TeacherWords label={t("From your teacher")}>{reply.words}</TeacherWords>}
      {reply.points.length > 0 && <TextReply reply={reply} />}
    </>
  );
}

/** While a photo of a page becomes words, and after: they're the student's to put right. */
function PageNote({ isReading, wasRead }: { isReading: boolean; wasRead: boolean }) {
  const t = useExtracted();

  if (!isReading && !wasRead) {
    return null;
  }

  return (
    <p className="text-sm font-medium" role="status">
      {isReading
        ? t({
            description: "A photo of a handwritten page is being turned into text.",
            message: "Reading your page…",
          })
        : t("Read it through and fix what the photo got wrong")}
    </p>
  );
}

/** Once it's checked point by point, the reply already shows the text. */
function isShownInReply({ state, task: { reply } }: { state: Task["state"]; task: Task }): boolean {
  return state === "checked" && reply !== null && reply.points.length > 0;
}

function Files({
  files,
  isOpen,
  onPick,
  onRemove,
  pending,
  task: { accepts, readFor },
  workId,
}: {
  files: Task["files"];
  isOpen: boolean;
  onPick: (files: File[]) => void;
  onRemove: (name: string) => void;
  pending: number;
  task: Task;
  workId: string | null;
}) {
  const canAdd = isOpen && accepts.some((way) => way !== "text");

  // For a text a photo is the other way to write it, so it stays small until there is one.
  if (canAdd && readFor && files.length === 0) {
    return <AddPage isBusy={pending > 0} onPick={onPick} />;
  }

  return (
    (files.length > 0 || canAdd) && (
      <WorkTiles>
        {workId && (
          <WorkFiles files={files} onRemove={isOpen ? onRemove : undefined} workId={workId} />
        )}
        {canAdd && <AddWorkFile accepts={accepts} onPick={onPick} pending={pending} />}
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
            description: "[button] Takes back something already handed in, to change it.",
            message: "Change it",
          })}
        </Button>
        <EnterLink href="/today">{t("Today")}</EnterLink>
      </BottomBarActions>
    </BottomBar>
  );
}

/** Something to hand in: what was asked, what they've put in, and the teacher's words when they come. */
export function HandIn({ assignmentId, task }: { assignmentId: string; task: Task }) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [state, setState] = useState(task.state);
  const [files, setFiles] = useState(task.files);
  const [workId, setWorkId] = useState(task.workId);
  const [text, setText] = useState(task.text);
  const [saved, setSaved] = useState(task.text);
  const [isSending, startSending] = useTransition();
  const isOpen = state === "open" && task.isYearOpen;
  const asksText = task.accepts.includes("text");
  // A page of writing becomes words they can correct. Any other photo is only a photo.
  const isText = task.readFor !== null;

  const paste = usePasted(text);

  useDraft({ assignmentId, isOpen, onSaved: setSaved, paste, saved, text });

  const { isReading, readPage, wasRead } = usePhotoText((words) =>
    setText((before) => [before.trim(), words].filter(Boolean).join("\n\n")),
  );

  const { add, pending } = useWorkFiles({
    assignmentId,
    onAdded: (added) => {
      setFiles(added.files);
      setWorkId(added.workId);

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
        setFiles(answer.data.files);
      } else {
        failed();
      }
    });

  const handIn = () =>
    startSending(async () => {
      const { data: answer } = await safeAsync(() =>
        changeOwnWork("handIn", {
          assignmentId,
          pasted: paste.hasPasted(),
          text: asksText ? text : null,
        }),
      );

      if (answer?.status === "ready") {
        setWorkId(answer.data.workId);
        setSaved(text);
        setState("handedIn");
      } else {
        failed();
      }
    });

  const takeBack = (handedIn: string) =>
    startSending(async () => {
      const { data: answer } = await safeAsync(() =>
        changeOwnWork("takeBackHandIn", { workId: handedIn }),
      );

      if (answer?.status === "ready") {
        setState("open");
      } else if (answer?.status === "refused") {
        showErrorToast(t("Your teacher has read it already"));
      } else {
        failed();
      }
    });

  const isEmpty = !text.trim() && files.length === 0;

  return (
    <>
      {task.reply && state !== "handedIn" && <Reply reply={task.reply} />}
      {task.prompt && (
        <p className="max-w-column text-base leading-7 wrap-anywhere whitespace-pre-line">
          {task.prompt}
        </p>
      )}
      {isOpen && <ReadFor points={task.readFor ?? []} />}
      {state === "handedIn" && <WithTeacher />}

      {asksText && !isShownInReply({ state, task }) && (
        <WrittenAnswer isOpen={isOpen} onChange={setText} onPaste={paste.notePaste} text={text} />
      )}
      {isOpen && <PageNote isReading={isReading} wasRead={wasRead} />}

      <Files
        files={files}
        isOpen={isOpen}
        onPick={add}
        onRemove={remove}
        pending={pending}
        task={task}
        workId={workId}
      />
      {isOpen && (
        <BottomBar>
          <EnterButton
            busy={isSending}
            disabled={isEmpty || pending > 0 || isReading}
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
