"use client";

import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type HandIn as Task } from "@zoonk/core/schools/work/see-hand-in";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useSaveOnLeave } from "@zoonk/learn/writing/use-save-on-leave";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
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
  saved,
  text,
}: {
  assignmentId: string;
  isOpen: boolean;
  onSaved: (text: string) => void;
  saved: string;
  text: string;
}) {
  const save = async (options?: { keepalive?: boolean }) => {
    if (!isOpen || text === saved) {
      return;
    }

    const answer = await changeOwnWork("keepDraft", { assignmentId, text }, options);

    if (answer?.status === "ready") {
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
  text,
}: {
  isOpen: boolean;
  onChange: (text: string) => void;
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
      placeholder={t("Write here")}
      value={text}
    />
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

  useDraft({ assignmentId, isOpen, onSaved: setSaved, saved, text });

  const { add, pending } = useWorkFiles({
    assignmentId,
    onAdded: (added) => {
      setFiles(added.files);
      setWorkId(added.workId);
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
        changeOwnWork("handIn", { assignmentId, text: asksText ? text : null }),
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
      {task.reply && (state === "checked" || state === "open") && (
        <TeacherWords label={t("From your teacher")}>{task.reply.words}</TeacherWords>
      )}
      {task.prompt && (
        <p className="max-w-column text-base leading-7 wrap-anywhere whitespace-pre-line">
          {task.prompt}
        </p>
      )}
      {state === "handedIn" && <WithTeacher />}

      {asksText && <WrittenAnswer isOpen={isOpen} onChange={setText} text={text} />}

      {(files.length > 0 || (isOpen && task.accepts.some((way) => way !== "text"))) && (
        <WorkTiles>
          {workId && (
            <WorkFiles files={files} onRemove={isOpen ? remove : undefined} workId={workId} />
          )}
          {isOpen && <AddWorkFile accepts={task.accepts} onPick={add} pending={pending} />}
        </WorkTiles>
      )}

      {isOpen && (
        <BottomBar>
          <EnterButton busy={isSending} disabled={isEmpty || pending > 0} onClick={handIn}>
            {t("Hand it in")}
          </EnterButton>
        </BottomBar>
      )}
      {state === "handedIn" && workId && (
        <BottomBar>
          <Button busy={isSending} onClick={() => takeBack(workId)} size="xl" variant="outline">
            {t({
              description: "[button] Takes back something already handed in, to change it.",
              message: "Change it",
            })}
          </Button>
          <EnterLink href="/today">{t("Today")}</EnterLink>
        </BottomBar>
      )}
    </>
  );
}
