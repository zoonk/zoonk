"use client";

import { type CodeProblem } from "@/components/family/family-code";
import {
  agreeToLetStudentsInAction,
  askAnotherColleagueAction,
  askColleagueAgainAction,
  askSchoolEmailCodeAction,
  nameColleagueAction,
  proveSchoolEmailAction,
  sayWhereYouTeachAction,
} from "@/lib/admission-actions";
import { useChange } from "@/lib/use-change";
import { getAdmissionVersion } from "@zoonk/core/schools/alone/admission-version";
import { type Admission } from "@zoonk/core/schools/alone/see-admission";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { TextStep } from "../text-step";
import { AgreeStep } from "./agree-step";
import { ColleagueStep } from "./colleague-step";
import { CodeStep, type EmailProblem, EmailStep } from "./email-steps";
import { Checking, LetIn, NotHere, TooYoung, WaitingForColleague } from "./standing";
import { type TeachingPlace, WhereStep } from "./where-step";

type Step =
  | { at: "agree" | "colleague" | "email" | "where" }
  | { at: "code"; email: string }
  | { at: "town"; name: string };

/** The first thing nobody answered yet. */
function findStep({ colleague, email, place }: Admission): Step {
  if (!place) {
    return { at: "where" };
  }

  if (!email) {
    return { at: "email" };
  }

  return { at: colleague ? "agree" : "colleague" };
}

function useEndWords(ended: Admission["lastEnded"]): string | null {
  const t = useExtracted();

  return (
    ended &&
    {
      colleagueSaidNo: t("Last time, whoever got the email said it isn’t them."),
      refused: t("We couldn’t confirm it last time. Check each answer and try again."),
      stopped: t("Your students can’t log in anymore. You can ask again."),
    }[ended]
  );
}

/** Four questions and one sentence, each on its own. What was answered is kept, so whoever leaves goes on from there. */
export function LetStudentsIn({
  admission,
  country,
  name,
  schoolId,
}: {
  admission: Admission;
  country: string;
  /** The teacher's own, as their account says it. */
  name: string;
  schoolId: string;
}) {
  const t = useExtracted();
  const [step, setStep] = useState<Step>(() => findStep(admission));
  const [emailProblem, setEmailProblem] = useState<EmailProblem | null>(null);
  const [codeProblem, setCodeProblem] = useState<CodeProblem | null>(null);
  const [isSent, setIsSent] = useState(true);
  const [isAsking, startAsking] = useTransition();
  const { colleague, email, from, place, state, tooYoung } = admission;
  const endWords = useEndWords(admission.lastEnded);

  const { change, pending } = useChange({
    alreadyAsked: t("You already asked. Open it from Today."),
    changed: t("Something changed. Check it and try again."),
    otherDomain: t("Their email has to be at the same school as yours."),
    ownAddress: t("That’s your own email. Write a colleague’s."),
    studentEmail: t("That’s a student’s email. Write a colleague’s."),
    tooManyEmails: t("That’s all for today. Try again tomorrow."),
  });

  const sayWhere = (said: TeachingPlace) =>
    change(() => sayWhereYouTeachAction({ place: said, schoolId }), {
      onDone: () => setStep({ at: "email" }),
    });

  const sendCode = (typed: string) =>
    startAsking(async () => {
      const { data } = await safeAsync(() => askSchoolEmailCodeAction({ email: typed, schoolId }));

      if (data?.status === "ready") {
        setEmailProblem(null);
        setCodeProblem(null);
        setStep({ at: "code", email: typed });
        return;
      }

      const reason = data?.status === "refused" ? data.reason : null;

      setEmailProblem(
        reason === "publicAddress" || reason === "tooManyEmails" || reason === "unreadableEmail"
          ? reason
          : "failed",
      );

      setStep({ at: "email" });
    });

  const { change: prove, pending: isProving } = useChange();

  const proveCode = (typed: string, code: string) =>
    prove(
      async () => {
        const answer = await proveSchoolEmailAction({ code, email: typed, schoolId });
        const reason = "reason" in answer ? answer.reason : null;

        // What was wrong is said under the boxes, where they're looking.
        if (reason === "codeGone" || reason === "codeWrong") {
          setCodeProblem(reason === "codeGone" ? "gone" : "wrong");
          return { status: "secondStepNeeded" };
        }

        return answer;
      },
      { onDone: () => setStep({ at: "colleague" }) },
    );

  if (state === "notHere") {
    return <NotHere />;
  }

  if (state === "approved") {
    return <LetIn />;
  }

  if (state === "checking") {
    return <Checking />;
  }

  if (state === "colleague" && colleague) {
    return (
      <WaitingForColleague
        busy={pending}
        colleague={colleague}
        isSent={isSent}
        onAgain={() =>
          change(() => askColleagueAgainAction(schoolId), {
            onDone: (sent) => setIsSent(sent.isSent),
          })
        }
        onAnother={() =>
          change(() => askAnotherColleagueAction(schoolId), {
            onDone: () => setStep({ at: "colleague" }),
          })
        }
      />
    );
  }

  if (tooYoung && from !== null) {
    return <TooYoung from={from} />;
  }

  // oxlint-disable-next-line typescript/switch-exhaustiveness-check -- Where they teach is what everyone starts with.
  switch (step.at) {
    case "agree":
      return (
        <AgreeStep
          busy={pending}
          from={from}
          name={name}
          onBack={() => setStep({ at: "colleague" })}
          onSend={(agreed) =>
            change(
              () =>
                agreeToLetStudentsInAction({
                  name: agreed,
                  schoolId,
                  version: getAdmissionVersion({ isForGrownUps: from === null }),
                }),
              { onDone: (sent) => setIsSent(sent.isSent) },
            )
          }
        />
      );
    case "code":
      return (
        <CodeStep
          busy={isProving || isAsking}
          email={step.email}
          onBack={() => setStep({ at: "email" })}
          onResend={() => sendCode(step.email)}
          onTyped={(code) => proveCode(step.email, code)}
          problem={codeProblem}
        />
      );
    case "colleague":
      return (
        <ColleagueStep
          busy={pending}
          onBack={() => setStep({ at: "email" })}
          onSend={(named) =>
            change(() => nameColleagueAction({ ...named, schoolId }), {
              onDone: () => setStep({ at: "agree" }),
            })
          }
          start={colleague}
        />
      );
    case "email":
      return (
        <EmailStep
          busy={isAsking}
          onBack={() => setStep({ at: "where" })}
          onSend={sendCode}
          problem={emailProblem}
          school={place?.name ?? ""}
          start={email ?? ""}
        />
      );
    case "town":
      return (
        <TextStep
          autoComplete="address-level2"
          busy={pending}
          onBack={() => setStep({ at: "where" })}
          onNext={(town) => sayWhere({ from: "typed", name: step.name, town })}
          start={place?.town ?? ""}
          title={t("Which town is it in?")}
        />
      );
    default:
      return (
        <WhereStep
          busy={pending}
          country={country}
          line={endWords}
          name={place?.name ?? ""}
          onListed={(officialSchoolId) => sayWhere({ from: "list", officialSchoolId })}
          onTyped={(typed) => setStep({ at: "town", name: typed })}
        />
      );
  }
}
