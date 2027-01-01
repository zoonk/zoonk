"use client";

import { askQuestionsAction } from "@/lib/plan-actions";
import { useChange } from "@/lib/use-change";
import { useLookAgain } from "@/lib/use-look-again";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type QuestionsMaking } from "@zoonk/core/schools/library/ask-questions";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SchoolCover } from "../look/school-cover";
import { useWaitWords } from "../plan/use-wait-words";

/** Three more of them, written for everyone: on their way, one press from it, or why nobody can. */
function useMaking({ making, onAsked }: { making: QuestionsMaking; onAsked?: () => void }) {
  const t = useExtracted();
  const router = useRouter();
  const { about, age, id, mayAsk, state } = making;

  const whyNot = useWaitWords(
    state === "needsPlan" || state === "stopped" ? { kind: state } : null,
  );

  const { change, pending } = useChange({
    enoughQuestions: t("There are plenty of questions on this already."),
  });

  // It's on its way from the press on, and what's read next says the rest.
  const [askedFrom, setAskedFrom] = useState<QuestionsMaking | null>(null);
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
        ? () =>
            change(() => askQuestionsAction({ about, age, ids: [id] }), {
              onDone: () => {
                setAskedFrom(making);
                look();
              },
            })
        : null,
    isWriting,
    pending,
    words: isWriting
      ? t({
          description: "Three questions a teacher asked for are being written.",
          message: "We’re making 3 questions. They’ll show up here in a few minutes.",
        })
      : words,
  };
}

function MakingLine({ children }: React.PropsWithChildren) {
  return (
    <span className="text-foreground flex items-center gap-2.5 text-base font-medium" role="status">
      {children}
    </span>
  );
}

/** A topic or a skill nobody wrote a question for: its picture without color, and the press that makes the first ones. */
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
                description: "[button] Has three questions written on a topic.",
                message: "Make 3 questions",
              })}
            </EnterButton>
          )
        }
        ground="unwritten"
        line={title ? chip : undefined}
        note={
          words &&
          (isWriting ? (
            <MakingLine>
              <Spinner aria-hidden="true" />
              {words}
            </MakingLine>
          ) : (
            words
          ))
        }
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
    return (
      <MakingLine>
        <Spinner aria-hidden="true" />
        {words}
      </MakingLine>
    );
  }

  return (
    ask && (
      <div className="flex flex-col items-start gap-2">
        {words && <p className="text-muted-foreground text-sm">{words}</p>}
        <Button busy={pending} onClick={ask} size="lg" variant="outline">
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "[button] Has three more questions written on a topic that has some.",
            message: "Make 3 more",
          })}
        </Button>
      </div>
    )
  );
}
