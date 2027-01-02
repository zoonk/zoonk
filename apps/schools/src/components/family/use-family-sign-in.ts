"use client";

import { type sendFamilyCode } from "@/lib/enter/enter-requests";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { announceAuthChange } from "@zoonk/learner-web/lib/auth/auth-change";
import { safeAsync } from "@zoonk/utils/error";
import { useState, useTransition } from "react";
import { type CodeProblem } from "./family-code";

/** Tries a family's code and opens `next`, once whoever is signed in here said whether that's them. */
export function useFamilySignIn({
  next,
  send,
}: {
  /** The page the code opens. */
  next: Parameters<typeof getPathname>[0]["href"];
  send: (typed: { code: string; joinsAccount: boolean }) => ReturnType<typeof sendFamilyCode>;
}) {
  const locale = useAppLocale();
  const [problem, setProblem] = useState<CodeProblem | null>(null);
  /** Who is signed in here, the code they typed, and whether the school has them as somebody else already. */
  const [adult, setAdult] = useState<{ code: string; isOther: boolean; name: string } | null>(null);
  const [isChecking, startChecking] = useTransition();

  const check = (code: string, joinsAccount = false) =>
    startChecking(async () => {
      const { data: answer } = await safeAsync(() => send({ code, joinsAccount }));

      if (answer?.status === "ready" || answer?.status === "joined") {
        announceAuthChange();
        location.replace(getPathname({ href: next, locale }));
      } else if (answer?.status === "adultSignedIn" || answer?.status === "otherPerson") {
        setAdult({ code, isOther: answer.status === "otherPerson", name: answer.name });
      } else {
        setAdult(null);
        setProblem(answer?.status ?? "failed");
      }
    });

  return {
    check: (code: string) => check(code),
    /** What asking that person takes, or null when nobody is. */
    here: adult && {
      isOther: adult.isOther,
      name: adult.name,
      onEnded: () => check(adult.code),
      onJoin: () => check(adult.code, true),
    },
    isChecking,
    problem,
    setProblem,
  };
}
