"use client";

import { type PictureKind, getKindPicture } from "@/components/look/kind-stickers";
import { QuestionPage } from "@/components/look/question-page";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useId } from "react";
import { StepBack } from "../step-back";

/** One question, a field or two under it, and one button pinned to the bottom that answers it. */
export function QuestionForm({
  action,
  busy,
  canSend,
  children,
  kind,
  line,
  onBack,
  onSend,
  title,
}: {
  action: string;
  busy: boolean;
  canSend: boolean;
  children: React.ReactNode;
  kind: PictureKind;
  line?: React.ReactNode;
  /** Left out on the first one. */
  onBack?: () => void;
  onSend: () => void;
  title: string;
}) {
  const id = useId();

  return (
    <QuestionPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={busy} disabled={!canSend} enter="host" form={id} type="submit">
              {action}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      line={line}
      picture={getKindPicture(kind)}
      title={title}
      top={onBack && <StepBack onBack={onBack} />}
    >
      <form
        className="flex flex-col gap-4"
        id={id}
        onSubmit={(event) => {
          event.preventDefault();

          if (canSend && !busy) {
            onSend();
          }
        }}
      >
        {children}
      </form>
    </QuestionPage>
  );
}
