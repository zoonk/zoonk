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
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { TextStep } from "../text-step";
import { AgreeStep } from "./agree-step";
import { type Colleague, ColleagueStep } from "./colleague-step";
import { CodeStep, type EmailProblem, EmailStep } from "./email-steps";
import { Checking, LetIn, NotHere, SaidNo, TooYoung, WaitingForColleague } from "./standing";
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
      refused: t("We couldn’t confirm it last time. Check each answer and try again."),
      stopped: t("Your students can’t log in anymore. You can ask again."),
    }[ended]
  );
}

/** Why an answer was turned down, for what a teacher can do something about. */
function useAdmissionReasons(): Partial<Record<string, string>> {
  const t = useExtracted();

  return {
    alreadyAsked: t("You already asked. Open it from Today."),
    changed: t("Something changed. Check it and try again."),
    tooManyEmails: t("That’s all for today. Try again tomorrow."),
  };
}

const EMAIL_REASONS = ["otherDomain", "ownAddress", "studentEmail"] as const;
type EmailReason = (typeof EMAIL_REASONS)[number];

/** Names the colleague, with what's wrong with their email said under it. */
function useColleague({ onNamed, schoolId }: { onNamed: () => void; schoolId: string }) {
  const t = useExtracted();
  const [problem, setProblem] = useState<EmailReason | null>(null);

  const { change, pending } = useChange(
    {
      changed: t("Something changed. Check it and try again."),
      ...Object.fromEntries(EMAIL_REASONS.map((reason) => [reason, null])),
    },
    {
      onRefused: Object.fromEntries(
        EMAIL_REASONS.map((reason) => [reason, () => setProblem(reason)]),
      ),
    },
  );

  const words: Record<EmailReason, string> = {
    otherDomain: t("It has to be at the same school as yours."),
    ownAddress: t("That’s your own email."),
    studentEmail: t("That’s a student’s email."),
  };

  return {
    isNaming: pending,
    nameColleague: (named: Colleague) =>
      change(() => nameColleagueAction({ ...named, schoolId }), {
        onDone: () => {
          setProblem(null);
          onNamed();
        },
      }),
    problem: problem && words[problem],
  };
}

const CODE_PROBLEMS: Partial<Record<string, CodeProblem>> = {
  codeGone: "gone",
  codeWrong: "wrong",
};

/** Sends a code to the address and takes it back, with what was wrong said on the page it's about. */
function useSchoolEmail({ onStep, schoolId }: { onStep: (step: Step) => void; schoolId: string }) {
  const [emailProblem, setEmailProblem] = useState<EmailProblem | null>(null);
  const [codeProblem, setCodeProblem] = useState<CodeProblem | null>(null);
  const [isAsking, startAsking] = useTransition();
  const [isProving, startProving] = useTransition();
  const router = useRouter();

  const sendCode = (typed: string) =>
    startAsking(async () => {
      const { data } = await safeAsync(() => askSchoolEmailCodeAction({ email: typed, schoolId }));

      if (data?.status === "ready") {
        setEmailProblem(null);
        setCodeProblem(null);
        onStep({ at: "code", email: typed });
        return;
      }

      const reason = data?.status === "refused" ? data.reason : null;

      setEmailProblem(
        reason === "publicAddress" || reason === "tooManyEmails" || reason === "unreadableEmail"
          ? reason
          : "failed",
      );

      onStep({ at: "email" });
    });

  /** What was wrong is said under the boxes, where they're looking. */
  const proveCode = (typed: string, code: string) =>
    startProving(async () => {
      const { data } = await safeAsync(() =>
        proveSchoolEmailAction({ code, email: typed, schoolId }),
      );

      if (data?.status === "ready") {
        onStep({ at: "colleague" });
        router.refresh();
        return;
      }

      const reason = data?.status === "refused" ? data.reason : "";
      setCodeProblem(CODE_PROBLEMS[reason] ?? "failed");
    });

  return { codeProblem, emailProblem, isAsking, isProving, proveCode, sendCode };
}

/** Four questions and one sentence, each on its own. What was answered is kept, so whoever leaves goes on from there. */
function Questions({
  admission,
  country,
  name,
  onSent,
  schoolId,
}: {
  admission: Admission;
  country: string;
  /** The teacher's own, as their account says it. */
  name: string;
  /** Whether the letter to the colleague left. */
  onSent: (isSent: boolean) => void;
  schoolId: string;
}) {
  const t = useExtracted();
  const [step, setStep] = useState<Step>(() => findStep(admission));
  const { colleague, email, from, place } = admission;
  const endWords = useEndWords(admission.lastEnded);

  const { change, pending } = useChange(useAdmissionReasons());

  // Asked about on the next page, before what was saved is read again.
  const [school, setSchool] = useState(place?.name ?? "");

  const sayWhere = (said: TeachingPlace, called: string) =>
    change(() => sayWhereYouTeachAction({ place: said, schoolId }), {
      onDone: () => {
        setSchool(called);
        setStep({ at: "email" });
      },
    });

  const { codeProblem, emailProblem, isAsking, isProving, proveCode, sendCode } = useSchoolEmail({
    onStep: setStep,
    schoolId,
  });

  const { isNaming, nameColleague, problem } = useColleague({
    onNamed: () => setStep({ at: "agree" }),
    schoolId,
  });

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
              { onDone: (sent) => onSent(sent.isSent) },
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
          busy={isNaming}
          onBack={() => setStep({ at: "email" })}
          onSend={nameColleague}
          problem={problem}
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
          school={school}
          start={email ?? ""}
        />
      );
    case "town":
      return (
        <TextStep
          autoComplete="address-level2"
          busy={pending}
          onBack={() => setStep({ at: "where" })}
          onNext={(town) => sayWhere({ from: "typed", name: step.name, town }, step.name)}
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
          onListed={({ id, name: listed }) =>
            sayWhere({ from: "list", officialSchoolId: id }, listed)
          }
          onTyped={(typed) => setStep({ at: "town", name: typed })}
        />
      );
  }
}

/** Where a teacher alone stands with letting their students in: still answering, or waiting for somebody's yes. */
export function LetStudentsIn({
  admission,
  country,
  name,
  schoolId,
}: Omit<React.ComponentProps<typeof Questions>, "onSent">) {
  const t = useExtracted();
  const [isSent, setIsSent] = useState(true);
  const { colleague, from, state, tooYoung } = admission;

  const { change, pending } = useChange({
    changed: t("Something changed. Check it and try again."),
    tooManyEmails: t("That’s all for today. Try again tomorrow."),
  });

  if (state === "notHere") {
    return <NotHere />;
  }

  if (state === "approved") {
    return <LetIn />;
  }

  if (state === "checking") {
    return <Checking />;
  }

  const askAnother = () => change(() => askAnotherColleagueAction(schoolId));

  if (state === "saidNo" && colleague) {
    return <SaidNo busy={pending} colleague={colleague} onAnother={askAnother} />;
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
        onAnother={askAnother}
      />
    );
  }

  return tooYoung && from !== null ? (
    <TooYoung from={from} />
  ) : (
    <Questions
      admission={admission}
      country={country}
      name={name}
      onSent={setIsSent}
      schoolId={schoolId}
    />
  );
}
