"use client";

import { type CodeProblem, CodeBoxes } from "@/components/family/family-code";
import { getKindPicture } from "@/components/look/kind-stickers";
import { QuestionPage } from "@/components/look/question-page";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { StepBack } from "../step-back";
import { QuestionForm } from "./question-form";

const MAX_ADDRESS = 200;

export type EmailProblem = "failed" | "publicAddress" | "tooManyEmails" | "unreadableEmail";

/** The address their school gave them. One anybody can get says nothing of where they teach. */
export function EmailStep({
  busy,
  onBack,
  onSend,
  problem,
  school,
  start,
}: {
  busy: boolean;
  onBack: () => void;
  onSend: (email: string) => void;
  problem: EmailProblem | null;
  school: string;
  start: string;
}) {
  const t = useExtracted();
  const problemId = useId();
  const [email, setEmail] = useState(start);
  const title = t("What’s your email at {school}?", { school });

  const words: Record<Exclude<EmailProblem, "publicAddress">, string> = {
    failed: t("That didn’t work. Try again."),
    tooManyEmails: t("Too many tries today. Try again tomorrow."),
    unreadableEmail: t("We can’t read that email."),
  };

  return (
    <QuestionForm
      action={t("Send me a code")}
      busy={busy}
      canSend={email.trim() !== ""}
      kind="message"
      onBack={onBack}
      onSend={() => onSend(email.trim())}
      title={title}
    >
      <Input
        aria-describedby={problemId}
        aria-invalid={problem !== null}
        aria-label={title}
        autoComplete="email"
        autoFocus
        className="keep-touch-size h-14 rounded-xl px-4 text-lg md:text-lg"
        inputMode="email"
        maxLength={MAX_ADDRESS}
        onChange={(event) => setEmail(event.target.value)}
        spellCheck={false}
        value={email}
      />
      <p className="text-base empty:hidden" id={problemId} role="status">
        {problem === "publicAddress" ? (
          <>
            {t("We need the one your school gave you.")}{" "}
            <LearnLink className="underline underline-offset-4" href={NEW_SCHOOL_PATH}>
              {t("Don’t have one? Your school can sign up.")}
            </LearnLink>
          </>
        ) : (
          problem && words[problem]
        )}
      </p>
    </QuestionForm>
  );
}

export function CodeStep({
  busy,
  email,
  onBack,
  onResend,
  onTyped,
  problem,
}: {
  busy: boolean;
  email: string;
  onBack: () => void;
  onResend: () => void;
  onTyped: (code: string) => void;
  problem: CodeProblem | null;
}) {
  const t = useExtracted();

  return (
    <QuestionPage
      line={t("Type the code we sent to {email}.", { email })}
      picture={getKindPicture("message")}
      title={t("Check your email")}
      top={<StepBack onBack={onBack} />}
    >
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4">
        <CodeBoxes busy={busy} onTyped={onTyped} problem={problem} />
        <Button disabled={busy} onClick={onResend} size="lg" type="button" variant="ghost">
          {t("Send a new code")}
        </Button>
      </div>
    </QuestionPage>
  );
}
