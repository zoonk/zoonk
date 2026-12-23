"use client";

import { COLUMN_CONTENT_CLASS } from "@/components/public/column-screen";
import { type CliLoginAccess } from "@zoonk/core/staff/decide-cli-login";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Page } from "@zoonk/learn/_components/page";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { cn } from "@zoonk/ui/lib/utils";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { CircleCheckIcon, CircleXIcon, ShieldAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useActionState, useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { CompaniesGrant, StaffGrant } from "./cli-login-grant";
import {
  type CliLoginFailure,
  type CliLoginOutcome,
  type CliLoginState,
  decideCliLogin,
} from "./decide-cli-login";
import { LOGIN_COMMANDS } from "./login-command";

type FormState = { outcome: CliLoginOutcome } | { failure: CliLoginFailure } | null;

type Access = { access: CliLoginAccess };

/** The same code on the page that says what this login really gets, to decide there. */
function getAccessPath({ access, userCode }: Access & { userCode: string }) {
  return `?${new URLSearchParams({ access, user_code: userCode }).toString()}`;
}

/** The code the terminal shows, large, to hold against it; the form sends it as it is. */
function CodeReadout({ userCode }: { userCode: string }) {
  const t = useExtracted("deviceLogin");

  return (
    <div className="@container flex justify-center">
      <p className="max-w-full rounded-xl border px-6 py-3 font-mono text-3xl font-medium tracking-[0.2em] wrap-anywhere sm:text-4xl @max-xs:px-3 @max-xs:text-xl @max-xs:tracking-normal">
        <span className="sr-only">{t("Check that it matches the code in your terminal.")} </span>
        {userCode}
      </p>
      <input name="userCode" type="hidden" value={userCode} />
    </div>
  );
}

/**
 * Enter in the field presses Approve, as a click would (so not while a decision is running): a
 * form's own Enter would press its first button, Deny.
 */
function CodeField({
  approveId,
  errorId,
  onChange,
  value,
}: {
  approveId: string;
  errorId?: string;
  onChange: (value: string) => void;
  value: string;
}) {
  const t = useExtracted("deviceLogin");
  const id = useId();

  const approveOnEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const approve = event.currentTarget.form?.elements.namedItem(approveId);

    if (
      event.key !== "Enter" ||
      event.nativeEvent.isComposing ||
      !(approve instanceof HTMLButtonElement)
    ) {
      return;
    }

    event.preventDefault();
    approve.click();
  };

  return (
    <Field>
      <FieldLabel htmlFor={id}>{t("Code from your terminal")}</FieldLabel>
      <Input
        aria-describedby={errorId}
        aria-invalid={errorId ? true : undefined}
        autoCapitalize="characters"
        autoComplete="off"
        className="font-mono uppercase"
        id={id}
        name="userCode"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={approveOnEnter}
        placeholder="ABCD2345"
        required
        spellCheck={false}
        value={value}
      />
    </Field>
  );
}

/** Deny, then Approve as the bar's main action. Enter alone never approves a login: the learner presses it. */
function DecisionButtons({ approveId, hasCode }: { approveId: string; hasCode: boolean }) {
  const t = useExtracted("deviceLogin");
  const { data, pending } = useFormStatus();
  const deciding = pending ? data?.get("decision") : null;

  return (
    <BottomBarActions>
      <QuestionSecondAction
        busy={deciding === "deny"}
        disabled={!hasCode || deciding === "approve"}
        name="decision"
        type="submit"
        value="deny"
      >
        {t("Deny")}
      </QuestionSecondAction>

      <EnterButton
        busy={deciding === "approve"}
        disabled={!hasCode || deciding === "deny"}
        enter="off"
        id={approveId}
        name="decision"
        type="submit"
        value="approve"
      >
        {t("Approve")}
      </EnterButton>
    </BottomBarActions>
  );
}

function FailureNote({ access, failure, id }: Access & { failure: CliLoginFailure; id: string }) {
  const t = useExtracted("deviceLogin");
  const values = { command: LOGIN_COMMANDS[access] };

  const messages: Record<CliLoginFailure, string> = {
    expired: t("This code has expired. Run {command} again for a new one.", values),
    failed: t("That didn’t work. Try again in a moment."),
    tooMany: t(
      "Too many tries from this network. Wait 30 minutes, then run {command} again.",
      values,
    ),
    used: t("This code was already used. Run {command} again for a new one.", values),
    wrong: t(
      "No login is waiting for this code. Check it against your terminal, or run {command} again.",
      values,
    ),
  };

  return (
    <p className="text-destructive-text text-sm" id={id} role="alert">
      {messages[failure]}
    </p>
  );
}

function Outcome({ email, outcome }: { email: string; outcome: CliLoginOutcome }) {
  const t = useExtracted("deviceLogin");
  const approved = outcome === "approved";

  const text: Record<CliLoginOutcome, { body: string; title: string }> = {
    approved: {
      body: t("Go back to your terminal. The CLI is ready to use."),
      title: t("You’re logged in"),
    },
    denied: {
      body: t("The CLI got no access. You can close this page."),
      title: t("Login denied"),
    },
    needsStaff: {
      body: t(
        "The CLI got no access, because {email} isn’t a staff account. Log in with your staff account, then run {command} again.",
        { command: LOGIN_COMMANDS.staff, email },
      ),
      title: t("This login needs a Zoonk staff account"),
    },
  };

  return (
    <div className="flex flex-col items-start gap-2" role="status">
      {approved ? (
        <CircleCheckIcon aria-hidden="true" className="text-success mb-2 size-6" />
      ) : (
        <CircleXIcon aria-hidden="true" className="text-muted-foreground mb-2 size-6" />
      )}

      <h2 className="text-section outline-none" ref={(node) => node?.focus()} tabIndex={-1}>
        {text[outcome].title}
      </h2>
      <p className="text-muted-foreground">{text[outcome].body}</p>
    </div>
  );
}

export function CliLoginForm({
  access,
  email,
  userCode,
}: Access & { email: string; userCode?: string }) {
  const t = useExtracted("deviceLogin");

  const errorId = useId();
  const approveId = useId();
  const [code, setCode] = useState(userCode ?? "");

  const [state, formAction] = useActionState(
    async (_previous: FormState, formData: FormData): Promise<FormState> => {
      const decision = formData.get("decision") === "deny" ? "deny" : "approve";
      const submittedCode = formData.get("userCode");
      const typedCode = typeof submittedCode === "string" ? submittedCode.trim() : "";

      const result = await untilNavigation(
        decideCliLogin({ decision, shown: access, userCode: typedCode }),
      ).catch((): CliLoginState => ({ failure: "failed" }));

      if (result === LEFT) {
        return null;
      }

      if (result && "access" in result) {
        globalThis.location.replace(getAccessPath({ access: result.access, userCode: typedCode }));
        return null;
      }

      return result;
    },
    null,
  );

  const failed = state && "failure" in state ? state : null;

  if (state && "outcome" in state) {
    return <Outcome email={email} outcome={state.outcome} />;
  }

  return (
    <form action={formAction} className="contents">
      <Page className={cn(COLUMN_CONTENT_CLASS, "flex-1 gap-8")}>
        {userCode ? (
          <CodeReadout userCode={userCode} />
        ) : (
          <CodeField
            approveId={approveId}
            errorId={failed ? errorId : undefined}
            onChange={setCode}
            value={code}
          />
        )}

        {access === "staff" ? <StaffGrant email={email} /> : <CompaniesGrant />}

        <p className="bg-warning/12 mt-auto flex items-center gap-3 rounded-xl px-4 py-3 text-sm">
          <ShieldAlertIcon aria-hidden="true" className="text-warning-text size-4 shrink-0" />
          {t({
            description:
              "The warning above Deny and Approve on the CLI login page: someone may have sent the learner this link to get into their account.",
            message: "Didn’t start this login? Deny it.",
          })}
        </p>
      </Page>

      <BottomBar
        note={failed && <FailureNote access={access} failure={failed.failure} id={errorId} />}
      >
        <DecisionButtons approveId={approveId} hasCode={Boolean(code.trim())} />
      </BottomBar>
    </form>
  );
}
