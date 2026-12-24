"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { StepBack } from "./step-back";
import { StepPage } from "./step-page";

const MAX_LENGTH = 120;

/** One question answered with a few words. */
export function TextStep({
  action,
  autoComplete,
  busy = false,
  inputMode,
  onBack,
  onNext,
  problem = null,
  start = "",
  title,
}: {
  /** What the button does, when it isn't only going on. */
  action?: string;
  autoComplete: string;
  busy?: boolean;
  inputMode?: "email";
  /** Left out where it's the first question. */
  onBack?: () => void;
  onNext: (typed: string) => void;
  /** What's wrong with what they typed. */
  problem?: string | null;
  start?: string;
  title: string;
}) {
  const t = useExtracted();
  const formId = useId();
  const problemId = useId();
  const [typed, setTyped] = useState(start);

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton
              busy={busy}
              disabled={!typed.trim()}
              enter="host"
              form={formId}
              type="submit"
            >
              {action ?? t("Continue")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      start={onBack && <StepBack onBack={onBack} />}
      title={title}
    >
      <form
        className="flex flex-col gap-3"
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();

          if (typed.trim() && !busy) {
            onNext(typed.trim());
          }
        }}
      >
        <Input
          aria-describedby={problemId}
          aria-invalid={problem !== null}
          aria-label={title}
          autoComplete={autoComplete}
          autoFocus
          className="keep-touch-size h-14 rounded-xl px-4 text-lg md:text-lg"
          enterKeyHint="next"
          inputMode={inputMode}
          maxLength={MAX_LENGTH}
          onChange={(event) => setTyped(event.target.value)}
          spellCheck={false}
          value={typed}
        />
        <p className="text-destructive-text text-base empty:hidden" id={problemId} role="status">
          {problem}
        </p>
      </form>
    </StepPage>
  );
}

export function NameStep({
  name,
  onBack,
  onNext,
}: {
  name: string;
  onBack: () => void;
  onNext: (name: string) => void;
}) {
  const t = useExtracted();

  return (
    <TextStep
      autoComplete="organization"
      onBack={onBack}
      onNext={onNext}
      start={name}
      title={t("What’s its full name?")}
    />
  );
}

export function TownStep({
  onBack,
  onNext,
  opening,
}: {
  onBack: () => void;
  onNext: (town: string) => void;
  opening: boolean;
}) {
  const t = useExtracted();

  return (
    <TextStep
      autoComplete="address-level2"
      busy={opening}
      onBack={onBack}
      onNext={onNext}
      title={t("Which town is it in?")}
    />
  );
}
