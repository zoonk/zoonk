"use client";

import { StepBack } from "@/components/setup/step-back";
import { StepPage } from "@/components/setup/step-page";
import { type SignInClass } from "@zoonk/core/schools/keys/sign-in-student";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { LetterCode } from "./letter-code";

/** An older student without a camera types what's printed under their name. */
export function CardCodeStep({
  isEntering,
  isWrong,
  onBack,
  onTry,
  onTyped,
  school,
}: {
  isEntering: boolean;
  isWrong: boolean;
  onBack: () => void;
  onTry: () => void;
  onTyped: (given: string) => void;
  school: SignInClass["school"];
}) {
  const t = useExtracted();
  const [code, setCode] = useState("");

  return (
    <StepPage
      picture={getKindPicture("loginCard")}
      school={school}
      start={<StepBack onBack={onBack} />}
      title={t("What’s the code on your card?")}
    >
      <div aria-busy={isEntering} className="flex flex-col items-center gap-3">
        <LetterCode
          autoFocus
          code={code}
          disabled={isEntering}
          isWrong={isWrong}
          label={t("The code on your card")}
          onChange={(typed) => {
            setCode(typed);
            onTry();
          }}
          onComplete={(typed) => {
            onTyped(typed);
            setCode("");
          }}
        />
        <p className="text-destructive-text min-h-5 text-sm" role="status">
          {isWrong && t("That code isn’t right. Try again.")}
        </p>
      </div>
    </StepPage>
  );
}
