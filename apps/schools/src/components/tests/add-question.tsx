"use client";

import { changeTestAction, readBankAction, writeQuestionAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type TestBank } from "@zoonk/core/schools/tests/make-test";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Toggle } from "@zoonk/ui/components/toggle";
import { safeAsync } from "@zoonk/utils/error";
import { PencilIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { FormSheet } from "../app/form-sheet";
import {
  EMPTY_QUESTION,
  OwnQuestionForm,
  type QuestionDraft,
  toOwnQuestion,
} from "./own-question-form";
import { useTestReasons } from "./use-test-reasons";

/** The bank's questions on one skill, read again when another skill is picked. */
function useBank(assignmentId: string) {
  const [bank, setBank] = useState<TestBank | null>(null);
  const [picked, setPicked] = useState<string | undefined>();
  const [isReading, setIsReading] = useState(true);

  useEffect(() => {
    let isOver = false;

    void safeAsync(() => readBankAction({ assignmentId, skillId: picked })).then(({ data }) => {
      if (!isOver) {
        setBank(
          data?.status === "ready" ? data.data : { questions: [], skillId: null, skills: [] },
        );

        setIsReading(false);
      }
    });

    return () => {
      isOver = true;
    };
  }, [assignmentId, picked]);

  return {
    bank,
    drop: (itemId: string) =>
      setBank(
        (now) => now && { ...now, questions: now.questions.filter((one) => one.itemId !== itemId) },
      ),
    isReading,
    pick: (skillId: string) => {
      setPicked(skillId);
      setIsReading(true);
      setBank((now) => now && { ...now, questions: [], skillId });
    },
  };
}

function BankQuestions({
  assignmentId,
  bank,
  language,
  onTaken,
}: {
  assignmentId: string;
  bank: TestBank;
  language: string;
  onTaken: (itemId: string) => void;
}) {
  const t = useExtracted();
  const why = useTestReasons();
  const { change, pending } = useChange(why);

  return (
    <ListGroup>
      {bank.questions.map(({ choices, itemId, text }) => (
        <ListRow className="items-start py-3" key={itemId}>
          <ListRowContent>
            <ListRowTitle className="font-normal" lang={language}>
              <ItemLine locale={language} text={text} />
            </ListRowTitle>
            {choices.length > 0 && (
              <span className="text-muted-foreground text-sm" lang={language}>
                {choices.join(" · ")}
              </span>
            )}
          </ListRowContent>
          <Button
            aria-label={t("Add this question")}
            disabled={pending}
            onClick={() =>
              change(() => changeTestAction({ assignmentId, change: { itemId, kind: "add" } }), {
                onDone: () => onTaken(itemId),
              })
            }
            size="icon"
            variant="outline"
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </ListRow>
      ))}
    </ListGroup>
  );
}

/** One question to read and mend before it goes in, the teacher's or a model's. */
function OwnQuestionSheet({
  assignmentId,
  draft: first,
  onClose,
  skillId,
}: {
  assignmentId: string;
  draft: QuestionDraft;
  onClose: () => void;
  skillId: string | null;
}) {
  const t = useExtracted();
  const why = useTestReasons();
  const { change, pending } = useChange(why);
  const [draft, setDraft] = useState(first);
  const question = toOwnQuestion(draft);

  return (
    <FormSheet
      action={t("Add to the test")}
      busy={pending}
      canSave={question !== null}
      onClose={onClose}
      onSubmit={() =>
        question &&
        change(
          () => changeTestAction({ assignmentId, change: { kind: "own", question, skillId } }),
          { onDone: onClose },
        )
      }
      title={t({
        description: "A question a teacher wrote for a test.",
        message: "Your own question",
      })}
    >
      <OwnQuestionForm draft={draft} onChange={setDraft} />
    </FormSheet>
  );
}

/** From the bank with a press, or a new one: written here, or by a model for the teacher to take or leave. */
export function AddQuestion({
  assignmentId,
  language,
  onClose,
}: {
  assignmentId: string;
  language: string;
  onClose: () => void;
}) {
  const t = useExtracted();
  const why = useTestReasons();
  const { change } = useChange(why);
  const { bank, drop, isReading, pick } = useBank(assignmentId);
  const [own, setOwn] = useState<QuestionDraft | null>(null);
  const [isWriting, startWriting] = useTransition();
  const skillId = bank?.skillId ?? null;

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
    <Drawer onOpenChange={(open) => !open && !isWriting && onClose()} open>
      <DrawerPopup>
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
          {bank && bank.skills.length > 0 && (
            <div aria-label={t("Skills")} className="flex flex-wrap gap-2" role="group">
              {bank.skills.map(({ id, name }) => (
                <Toggle
                  className="h-auto min-h-10 py-1.5 text-start whitespace-normal"
                  key={id}
                  onPressedChange={() => pick(id)}
                  pressed={id === skillId}
                  variant="outline"
                >
                  {name}
                </Toggle>
              ))}
            </div>
          )}
          {isReading ? (
            <div aria-hidden="true" className="flex flex-col gap-4 py-3">
              {["w-3/4", "w-2/3", "w-4/5"].map((width) => (
                <Skeleton className={`h-4 rounded-sm ${width}`} key={width} />
              ))}
            </div>
          ) : (
            bank && (
              <BankQuestions
                assignmentId={assignmentId}
                bank={bank}
                language={language}
                onTaken={drop}
              />
            )
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
