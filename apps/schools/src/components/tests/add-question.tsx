"use client";

import { type TestMaking } from "@/lib/tests/test-making";
import { useChange } from "@/lib/use-change";
import { type FoundTopic } from "@zoonk/core/schools/tests/question-bank";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { safeAsync } from "@zoonk/utils/error";
import { PencilIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { LibraryField } from "../library/library-field";
import { BankQuestions } from "./bank-questions";
import { FoundTopics, PickedTopic } from "./found-topics";
import { EMPTY_QUESTION } from "./own-question-form";
import { OwnQuestionSheet } from "./own-question-sheet";
import { useBank } from "./use-bank";
import { useTestReasons } from "./use-test-reasons";

const PAUSE_MS = 250;

/** The official codes with questions for this class, as somebody types one or a few words of its topic. */
function useTopics(findTopics: TestMaking["findTopics"]) {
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
        const { data } = await safeAsync(() => findTopics(words));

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
  itemId,
  making,
  onAdded,
}: {
  itemId: string;
  making: TestMaking;
  onAdded: () => void;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());

  return (
    <Button
      aria-label={t("Add this question")}
      busy={pending}
      onClick={() => change(() => making.change({ itemId, kind: "add" }), { onDone: onAdded })}
      size="icon"
      variant="outline"
    >
      <PlusIcon aria-hidden="true" />
    </Button>
  );
}

type Adding = { making: TestMaking; onClose: () => void };

/** One more question: from our bank or a new one, and a school without our lessons writes its own. */
export function AddQuestion({
  hasLessons,
  isHeard,
  ...adding
}: Adding & {
  hasLessons: boolean;
  /** Whoever takes it doesn't read yet, so nobody types a question for them. */
  isHeard: boolean;
}) {
  return hasLessons ? (
    <FindQuestion {...adding} isHeard={isHeard} />
  ) : (
    <OwnQuestionSheet {...adding} draft={EMPTY_QUESTION} skillId={null} />
  );
}

/** From the bank with a press, or a new one of their own. */
function FindQuestion({ isHeard, making, onClose }: Adding & { isHeard: boolean }) {
  const t = useExtracted();
  const { isPending, topics, type, typed } = useTopics(making.findTopics);
  const [topic, setTopic] = useState<FoundTopic | null>(null);
  const [isOwn, setIsOwn] = useState(false);

  const from = useBank({
    first: null,
    read: async (asked) => {
      const answer = await making.readBank(asked);
      return answer.status === "ready" ? answer.data : null;
    },
  });

  const { bank, drop, load } = from;
  const skillId = bank?.skillId ?? null;
  const start = useEffectEvent(() => void load({}));

  useEffect(() => start(), []);

  if (isOwn) {
    return (
      <OwnQuestionSheet
        draft={EMPTY_QUESTION}
        making={making}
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

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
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
          {!isHeard && (
            <Button
              className="self-start"
              onClick={() => setIsOwn(true)}
              size="lg"
              variant="outline"
            >
              <PencilIcon aria-hidden="true" data-icon="inline-start" />
              {t("Write your own")}
            </Button>
          )}
          <LibraryField
            isPending={isPending}
            label={t("Type a code or a topic")}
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
                  <AddFromBank itemId={itemId} making={making} onAdded={() => drop(itemId)} />
                )}
              />
            </>
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
