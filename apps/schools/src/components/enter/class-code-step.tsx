"use client";

import { StepPage } from "@/components/setup/step-page";
import { findClassAction } from "@/lib/student-actions";
import { type SignInClass } from "@zoonk/core/schools/keys/sign-in-student";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { OtherWays } from "./enter-rows";
import { LetterCode } from "./letter-code";

/** What's on the board. It opens the class's numbers, and nobody's name. */
export function ClassCodeStep({
  onFound,
  onLeft,
  start,
}: {
  onFound: (found: SignInClass) => void;
  /** The code is right, and its school left. */
  onLeft: () => void;
  start?: React.ReactNode;
}) {
  const t = useExtracted();
  const problemId = useId();
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<"failed" | "wrong" | null>(null);
  const [isLooking, startTransition] = useTransition();

  function look(typed: string) {
    startTransition(async () => {
      const { data, error } = await safeAsync(() => findClassAction(typed));

      if (data === "schoolLeft") {
        onLeft();
      } else if (data) {
        onFound(data);
      } else {
        setProblem(error ? "failed" : "wrong");
        setCode(error ? typed : "");
      }
    });
  }

  return (
    <StepPage
      picture={getKindPicture("loginCode")}
      start={start}
      title={t("What’s your class’s code?")}
    >
      <div aria-busy={isLooking} className="flex flex-col items-center gap-3">
        <LetterCode
          autoFocus
          code={code}
          isWrong={problem === "wrong"}
          label={t("Your class’s code")}
          onChange={(typed) => {
            setCode(typed);
            setProblem(null);
          }}
          onComplete={look}
        />
        <p className="text-destructive-text min-h-5 text-sm" id={problemId} role="status">
          {problem === "wrong" && t("That code isn’t right. Check the board or your card.")}
          {problem === "failed" && t("That didn’t work. Try again.")}
        </p>
      </div>
      <OtherWays showsEmail />
    </StepPage>
  );
}
