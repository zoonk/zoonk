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
function TextStep({
  autoComplete,
  busy = false,
  onBack,
  onNext,
  start = "",
  title,
}: {
  autoComplete: string;
  busy?: boolean;
  onBack: () => void;
  onNext: (typed: string) => void;
  start?: string;
  title: string;
}) {
  const t = useExtracted();
  const formId = useId();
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
              {t("Continue")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      start={<StepBack onBack={onBack} />}
      title={title}
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();

          if (typed.trim() && !busy) {
            onNext(typed.trim());
          }
        }}
      >
        <Input
          aria-label={title}
          autoComplete={autoComplete}
          autoFocus
          className="keep-touch-size h-14 rounded-xl px-4 text-lg md:text-lg"
          enterKeyHint="next"
          maxLength={MAX_LENGTH}
          onChange={(event) => setTyped(event.target.value)}
          spellCheck={false}
          value={typed}
        />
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
