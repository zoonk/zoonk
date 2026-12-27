"use client";

import {
  changeTestAction,
  findTopicsAction,
  readBankAction,
  writeQuestionAction,
} from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type FoundTopic } from "@zoonk/core/schools/tests/question-bank";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { safeAsync } from "@zoonk/utils/error";
import { PencilIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { TopicBox } from "../library/topic-box";
import { BankQuestions } from "./bank-questions";
import { FoundTopics, PickedTopic } from "./found-topics";
import { EMPTY_QUESTION, type QuestionDraft } from "./own-question-form";
import { OwnQuestionSheet } from "./own-question-sheet";
import { useBank } from "./use-bank";
import { useTestReasons } from "./use-test-reasons";

const PAUSE_MS = 250;

/** The official codes with questions for this class, as somebody types one or a few words of its topic. */
function useTopics(assignmentId: string) {
  const [typed, setTyped] = useState("");
  const [topics, setTopics] = useState<FoundTopic[] | null>(null);
  const [isPending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef("");

  useEffect(() => () => clearTimeout(timer.current), []);

  const type = (next: string) => {
    const words = next.trim();
    setTyped(next);
    latest.current = words;
    clearTimeout(timer.current);

    if (!words) {
      setTopics(null);
      return;
    }

    timer.current = setTimeout(() => {
      startTransition(async () => {
        const { data } = await safeAsync(() => findTopicsAction({ assignmentId, typed: words }));

        // What's listed answers the words that are there, never the ones before them.
        if (latest.current === words) {
          setTopics(data?.status === "ready" ? data.data : []);
        }
      });
    }, PAUSE_MS);
  };

  return { isPending, topics, type, typed };
}

function AddFromBank({
  assignmentId,
  itemId,
  onAdded,
}: {
  assignmentId: string;
  itemId: string;
  onAdded: () => void;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());

  return (
    <Button
      aria-label={t("Add this question")}
      busy={pending}
      onClick={() =>
        change(() => changeTestAction({ assignmentId, change: { itemId, kind: "add" } }), {
          onDone: onAdded,
        })
      }
      size="icon"
      variant="outline"
    >
      <PlusIcon aria-hidden="true" />
    </Button>
  );
}

/** From the bank with a press, or a new one: written here, or by a model for the teacher to take or leave. */
export function AddQuestion({
  assignmentId,
  onClose,
}: {
  assignmentId: string;
  onClose: () => void;
}) {
  const t = useExtracted();
  const why = useTestReasons();
  const { change } = useChange(why);
  const { isPending, topics, type, typed } = useTopics(assignmentId);
  const [topic, setTopic] = useState<FoundTopic | null>(null);
  const [own, setOwn] = useState<QuestionDraft | null>(null);
  const [isWriting, startWriting] = useTransition();

  const from = useBank({
    first: null,
    read: async (asked) => {
      const answer = await readBankAction({ assignmentId, ...asked });
      return answer.status === "ready" ? answer.data : null;
    },
  });

  const { bank, drop, load } = from;
  const skillId = bank?.skillId ?? null;
  const start = useEffectEvent(() => void load({}));

  useEffect(() => start(), []);

  if (own) {
    return (
      <OwnQuestionSheet
        assignmentId={assignmentId}
        draft={own}
        onClose={onClose}
        skillId={skillId}
      />
    );
  }

  const open = (next: FoundTopic | null) => {
    type("");
    setTopic(next);
    void load(next ? { itemId: next.id } : {});
  };

  const write = () =>
    skillId &&
    startWriting(async () => {
      const { data } = await safeAsync(() => writeQuestionAction({ assignmentId, skillId }));

      if (data?.status === "ready") {
        const { options, right, text } = data.data;
        setOwn({ kind: "choice", options, right, sample: "", text });
        return;
      }

      const reason = data?.status === "refused" ? data.reason : "notWritten";
      change(async () => ({ reason, status: "refused" }));
    });

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && !isWriting && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "[test-question] Puts one more question in a test.",
              id: "addTestQuestion",
              message: "Add a question",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-5 pt-2">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setOwn(EMPTY_QUESTION)} size="lg" variant="outline">
              <PencilIcon aria-hidden="true" data-icon="inline-start" />
              {t("Write your own")}
            </Button>
            {skillId && (
              <Button busy={isWriting} onClick={write} size="lg" variant="outline">
                <SparklesIcon aria-hidden="true" data-icon="inline-start" />
                {t("Write one for me")}
              </Button>
            )}
          </div>
          <TopicBox
            isPending={isPending}
            onEnter={() => topics?.[0] && open(topics[0])}
            onType={type}
            typed={typed}
          />
          {topics ? (
            <FoundTopics onPick={open} topics={topics} />
          ) : (
            <>
              {topic && <PickedTopic onClose={() => open(null)} topic={topic} />}
              <BankQuestions
                from={from}
                renderEnd={(itemId) => (
                  <AddFromBank
                    assignmentId={assignmentId}
                    itemId={itemId}
                    onAdded={() => drop(itemId)}
                  />
                )}
              />
            </>
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
