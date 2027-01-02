"use client";

import { askQuestionsAction, askRoundQuestionsAction } from "@/lib/plan-actions";
import { useChange } from "@/lib/use-change";
import { useLookAgain } from "@/lib/use-look-again";
import { useSentKey } from "@/lib/use-sent-key";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type QuestionsMaking } from "@zoonk/core/schools/library/questions-making";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { SchoolCover } from "../look/school-cover";
import { useWaitWords } from "../plan/use-wait-words";

function send(key: string, { about, ...asked }: Pick<QuestionsMaking, "about" | "age" | "ids">) {
  return "roundTestId" in about
    ? askRoundQuestionsAction(key, { about, ...asked })
    : askQuestionsAction(key, { about, ...asked });
}

/** Some more of them, written for everyone: on their way, one press from it, or why nobody can. */
function useMaking({ making, onAsked }: { making: QuestionsMaking; onAsked?: () => void }) {
  const t = useExtracted();
  const router = useRouter();
  const { about, age, count, ids, mayAsk, state } = making;

  const whyNot = useWaitWords(
    state === "needsPlan" || state === "stopped" ? { kind: state } : null,
  );

  const { change, pending } = useChange({
    enoughQuestions: t("There are plenty of questions on this already."),
  });

  // It's on its way from the press on, and what's read next says the rest.
  const [askedFrom, setAskedFrom] = useState<QuestionsMaking | null>(null);
  // A press whose answer got lost is the same one when it's sent again. One after it got through asks for more.
  const keyOf = useSentKey();
  const answered = useRef(0);
  const isWriting = state === "writing" || askedFrom === making;
  const look = onAsked ?? (() => router.refresh());

  useLookAgain(isWriting, look);

  const words = {
    failed: t("They didn’t pass our checks. You can ask for others."),
    needsPlan: whyNot,
    none: null,
    stopped: whyNot,
    writing: null,
  }[state];

  return {
    ask:
      mayAsk && !isWriting && (state === "none" || state === "failed")
        ? () => {
            const asked = { about, age, ids };

            change(() => send(keyOf([asked, answered.current]), asked), {
              onDone: () => {
                answered.current += 1;
                setAskedFrom(making);
                look();
              },
            });
          }
        : null,
    isWriting,
    pending,
    words: isWriting
      ? t({
          description: "Questions a teacher asked for are being written. {count} is three or more.",
          message: "We’re making {count, number} questions. They’ll show up here in a few minutes.",
          values: { count },
        })
      : words,
  };
}

function MakingLine({ children }: React.PropsWithChildren) {
  return (
    <span className="text-foreground flex items-start gap-2.5 text-base font-medium" role="status">
      <Spinner aria-hidden="true" className="mt-1 shrink-0" />
      {children}
    </span>
  );
}

/** What nobody wrote a question for, such as a topic: its picture without color, and the press that makes the first ones. */
export function MakeFirstQuestions({
  chip,
  making,
  onAsked,
  picture,
  title,
}: {
  /** Its official code. */
  chip?: React.ReactNode;
  making: QuestionsMaking;
  /** Reads them again where they aren't the page's own. */
  onAsked?: () => void;
  picture: LessonIcon | null;
  /** Left out where the page has said it. */
  title?: React.ReactNode;
}) {
  const t = useExtracted();
  const { ask, isWriting, pending, words } = useMaking({ making, onAsked });

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          ask && (
            <EnterButton busy={pending} onClick={ask} size="lg">
              {t({
                description:
                  "[button] Has some questions written on a topic, or for a test. {count} is three or more.",
                message: "Make {count, number} questions",
                values: { count: making.count },
              })}
            </EnterButton>
          )
        }
        ground="unwritten"
        line={title ? chip : undefined}
        note={words && (isWriting ? <MakingLine>{words}</MakingLine> : words)}
        picture={picture}
        title={title ?? chip ?? t("No questions yet")}
      />
    </CoverShelf>
  );
}

/** Under the questions there are: three more. Nothing where nobody can ask. */
export function MakeMoreQuestions({
  making,
  onAsked,
}: {
  making: QuestionsMaking;
  onAsked?: () => void;
}) {
  const t = useExtracted();
  const { ask, isWriting, pending, words } = useMaking({ making, onAsked });

  if (isWriting) {
    return <MakingLine>{words}</MakingLine>;
  }

  return (
    ask && (
      <div className="flex flex-col items-start gap-2">
        {words && <p className="text-muted-foreground text-sm">{words}</p>}
        <Button busy={pending} onClick={ask} size="lg" variant="outline">
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description:
              "[button] Has more questions written on a topic that has some. {count} is three.",
            message: "Make {count, number} more",
            values: { count: making.count },
          })}
        </Button>
      </div>
    )
  );
}
