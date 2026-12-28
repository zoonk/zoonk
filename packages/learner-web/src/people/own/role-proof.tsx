"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { CODE_LENGTH, CodeInput } from "@zoonk/ui/components/code-input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@zoonk/ui/components/input-group";
import { ConfirmedMark } from "@zoonk/ui/patterns/person-page/timeline";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type AskedCode, askWorkCodeAction, proveWorkAction } from "./role-proof-actions";

type Role = OwnPage["experience"][number]["roles"][number];
type Problem = "address" | "expired" | "mailLimited" | "wrong";

/** The sheet may end at the field above it. */
function showProblem(problem: HTMLElement | null) {
  problem?.scrollIntoView({ block: "nearest" });
}

function ProofProblem({ domain, problem }: { domain: string; problem: Problem }) {
  const t = useExtracted();

  return (
    <p className="text-destructive-text text-sm" ref={showProblem} role="alert">
      {problem === "address" &&
        t({
          description: "Under a work email that isn't at the company's own domain.",
          message: "Use your own address at {domain}.",
          values: { domain },
        })}
      {problem === "expired" && t("That code expired. Send a new one.")}
      {problem === "mailLimited" &&
        t({
          description: "When somebody asked for too many emailed codes today.",
          message: "That’s a lot of codes for one day. Try again tomorrow.",
        })}
      {problem === "wrong" && t("That code isn’t right.")}
    </p>
  );
}

/** An address, then the code it got, in the same place. */
function ProofSteps({
  company,
  domain,
  roleId,
}: {
  company: string;
  domain: string;
  roleId: string;
}) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<{ email: string; id: string } | null>(null);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isPending, startTransition] = useTransition();

  const settleAsk = (asked: AskedCode | null, address: string) => {
    if (asked?.status === "sent") {
      setSent({ email: address, id: asked.id });
    } else if (!asked || asked.status === "failed") {
      failed();
    } else {
      setProblem(asked.status);
    }
  };

  const ask = () => {
    const address = email.trim();
    setProblem(null);

    startTransition(async () => {
      const { data } = await safeAsync(() =>
        untilNavigation(askWorkCodeAction({ email: address, roleId })),
      );

      if (data !== LEFT) {
        startTransition(() => settleAsk(data, address));
      }
    });
  };

  const prove = (typed: string) => {
    if (!sent) {
      return;
    }

    setProblem(null);

    startTransition(async () => {
      const { data } = await safeAsync(() =>
        untilNavigation(proveWorkAction({ ...sent, code: typed, roleId })),
      );

      if (data === LEFT || data === "proved") {
        return;
      }

      startTransition(() => {
        setCode("");

        if (data === "wrong" || data === "expired") {
          setProblem(data);
        } else {
          failed();
        }
      });
    });
  };

  return (
    <section className="flex flex-col gap-2 border-t pt-5">
      <h3 className="text-base font-medium">
        {t({
          description:
            "Over the field for a work email: once it's proved, they're among the people on {company}'s page.",
          message: "Appear on {company}’s page",
          values: { company },
        })}
      </h3>
      {sent ? (
        <>
          <p className="text-muted-foreground text-sm wrap-anywhere">
            {t("Enter the code we sent to {email}", { email: sent.email })}
          </p>
          <div className="mt-1">
            <CodeInput
              aria-label={t("Code")}
              autoFocus
              disabled={isPending}
              invalid={problem === "wrong"}
              onChange={(typed) => {
                setCode(typed);

                if (typed.length === CODE_LENGTH) {
                  prove(typed);
                }
              }}
              required={false}
              value={code}
            />
          </div>
        </>
      ) : (
        <>
          <label className="text-muted-foreground text-sm" htmlFor={`work-email-${roleId}`}>
            {t({
              description: "Under the title over the field for somebody's work email.",
              message: "We’ll email a code to your work address.",
            })}
          </label>
          <InputGroup className="mt-1">
            <InputGroupInput
              autoComplete="email"
              id={`work-email-${roleId}`}
              inputMode="email"
              onChange={(event) => setEmail(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  ask();
                }
              }}
              placeholder={`you@${domain}`}
              value={email}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                busy={isPending}
                disabled={!email.trim()}
                onClick={ask}
                variant="outline"
              >
                {t("Send code")}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </>
      )}
      {problem && <ProofProblem domain={domain} problem={problem} />}
      {sent && (
        <Button
          className="text-muted-foreground self-start px-0"
          disabled={isPending}
          onClick={() => {
            setSent(null);
            setCode("");
            setProblem(null);
          }}
          type="button"
          variant="ghost"
        >
          {t("Use another address")}
        </Button>
      )}
    </section>
  );
}

/** What stands behind a job at a company that runs its page, and the way to prove one that doesn't yet. */
export function RoleProof({ company, role }: { company: string; role: Role }) {
  const t = useExtracted();
  const { companyDomain, id, isConfirmed, isEmailProved } = role;

  if (!isEmailProved && !isConfirmed) {
    return companyDomain && <ProofSteps company={company} domain={companyDomain} roleId={id} />;
  }

  return (
    <ul className="flex flex-col gap-3 border-t pt-5 text-sm">
      {isEmailProved && (
        <li className="flex items-center gap-2.5">
          <span className="flex w-5 justify-center">
            <DoneMark />
          </span>
          {t({
            description: "In a job's fields: they showed they work there with an address there.",
            message: "Proved with your work email",
          })}
        </li>
      )}
      {isConfirmed && (
        <li className="flex items-center gap-2.5">
          <span className="flex w-5 justify-center">
            <ConfirmedMark />
          </span>
          {t({
            description:
              "What the blue check beside somebody's job means. {company} is where they worked.",
            message: "Confirmed by {company}",
            values: { company },
          })}
        </li>
      )}
    </ul>
  );
}
