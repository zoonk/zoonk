"use client";

import { TheirWords } from "@/components/notes/their-words";
import { seeAnswerAction } from "@/components/today/today-actions";
import { useChange } from "@/components/use-change";
import { answerQuestionAction } from "@/lib/actions/finish-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useSettle } from "./queue-context";

const MOST_WORDS = 1000;

function Words({ children }: { children: string }) {
  return (
    <p className="wrap-anywhere whitespace-pre-line">
      <TheirWords>{children}</TheirWords>
    </p>
  );
}

/** Only whoever was asked reads the question. */
export function AnswerQuestion({
  company,
  id,
  title,
  words,
}: {
  company: string;
  id: string;
  title: string;
  words: string;
}) {
  const t = useExtracted();
  const settle = useSettle();
  const { change, pending } = useChange();
  const [answer, setAnswer] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const label = t({
    description: "[lesson-answer] Label of a field: what somebody answers to a question.",
    id: "answerHint",
    message: "Answer",
  });

  return (
    <>
      <EnterButton onClick={() => setIsOpen(true)} size="lg">
        {label}
      </EnterButton>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-4 pt-2">
            <Words>{words}</Words>
            <Textarea
              aria-label={label}
              className="min-h-28"
              maxLength={MOST_WORDS}
              onChange={(event) => setAnswer(event.target.value)}
              value={answer}
            />
          </DrawerContent>
          <DrawerFooter>
            <EnterButton
              busy={pending}
              disabled={answer.trim() === ""}
              enter="off"
              onClick={() =>
                change(
                  () =>
                    answerQuestionAction({
                      company,
                      input: { answer: answer.trim(), questionId: id },
                    }),
                  {
                    onReady: () => {
                      setIsOpen(false);

                      settle(
                        t({
                          description: "After somebody answered a colleague's question.",
                          message: "Answer sent",
                        }),
                      );
                    },
                  },
                )
              }
              size="lg"
            >
              {t({ description: "Sends what somebody wrote.", message: "Send" })}
            </EnterButton>
          </DrawerFooter>
        </DrawerPopup>
      </Drawer>
    </>
  );
}

export function ReadAnswer({
  asked,
  company,
  id,
  title,
  words,
}: {
  asked: string | null;
  company: string;
  id: string;
  title: string;
  words: string;
}) {
  const t = useExtracted();
  const settle = useSettle();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <EnterButton onClick={() => setIsOpen(true)} size="lg">
        {t({
          description: "[navigation-action] A button. Opens an answer or a draft to read.",
          message: "Read it",
        })}
      </EnterButton>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-3 pt-2">
            {asked && (
              <div className="text-muted-foreground text-sm">
                <Words>{asked}</Words>
              </div>
            )}
            <Words>{words}</Words>
          </DrawerContent>
          <DrawerFooter>
            <EnterButton
              busy={pending}
              onClick={() =>
                change(() => seeAnswerAction({ company, id, kind: "note" }), {
                  onReady: () => {
                    setIsOpen(false);
                    settle(title);
                  },
                })
              }
              size="lg"
            >
              {t({ description: "A button. They read an answer.", message: "Got it" })}
            </EnterButton>
          </DrawerFooter>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
