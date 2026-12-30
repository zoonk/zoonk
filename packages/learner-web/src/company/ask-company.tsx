"use client";

import { MAX_ASK_WORDS } from "@zoonk/core/brands/lessons/ask-limits";
import { type CompanyAskInput } from "@zoonk/core/brands/lessons/contract";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Input, InputError } from "@zoonk/ui/components/input";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { getBrowserApiUrl } from "../lib/browser-api-url";

type Company = { name: string; slug: string };

/** Pressing the button is what agrees to it, and nothing says who sent it. */
async function sendAsk({ company, input }: { company: Company; input: CompanyAskInput }) {
  const { data: response } = await safeAsync(() =>
    fetch(`${getBrowserApiUrl()}/v1/brands/${encodeURIComponent(company.slug)}/asks`, {
      body: JSON.stringify(input),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    }),
  );

  return response?.ok ?? false;
}

/** Sends `words` to the company, and says so. It never says they answer, since we don't keep who asked. */
export function useAskCompany(company: Company) {
  const language = useAppLocale();
  const [outcome, setOutcome] = useState<{ isSent: boolean; words: string } | null>(null);
  const [busy, startTransition] = useTransition();

  return {
    ask: (typed: string) => {
      const words = typed.trim().slice(0, MAX_ASK_WORDS);

      if (words) {
        startTransition(async () => {
          const isSent = await sendAsk({ company, input: { language, words } });
          setOutcome({ isSent, words: typed });
        });
      }
    },
    busy,
    outcome,
  };
}

export function useSendToCompanyLabel(company: string): string {
  const t = useExtracted();

  return t({
    description:
      "Sends a company what a visitor of its page wants to know or do, in the words they typed. {company} is its name.",
    message: "Send this to {company}",
    values: { company },
  });
}

export function useSentToCompanyLabel(company: string): string {
  const t = useExtracted();

  return t({
    description:
      "Once a visitor's words went to a company. Nobody answers them here, so it promises nothing. {company} is its name.",
    message: "Sent to {company}",
    values: { company },
  });
}

/** `children` is the field, or nothing where one on the page already has their words. */
export function SendToCompany({
  children,
  className,
  company,
  words,
}: {
  children?: React.ReactNode;
  className?: string;
  company: Company;
  words: string;
}) {
  const t = useExtracted();
  const send = useSendToCompanyLabel(company.name);
  const sent = useSentToCompanyLabel(company.name);
  const { ask, busy, outcome } = useAskCompany(company);
  const said = outcome?.words === words ? outcome : null;

  return (
    <form
      className={cn("flex flex-col items-start gap-3", className)}
      onSubmit={(event) => {
        event.preventDefault();

        if (!busy && !said?.isSent) {
          ask(words);
        }
      }}
    >
      {children}
      {said?.isSent ? (
        <p className="flex min-h-9 items-center gap-2 text-sm font-medium" role="status">
          <DoneMark />
          {sent}
        </p>
      ) : (
        <Button busy={busy} disabled={!words.trim()} type="submit" variant="outline">
          {send}
        </Button>
      )}
      {said && !said.isSent && (
        <InputError role="alert">{t("That didn’t go through. Try again.")}</InputError>
      )}
    </form>
  );
}

/** The last thing on a company's page: what they still want, in their own words. */
export function AskCompany({ company }: { company: Company }) {
  const t = useExtracted();
  const id = useId();
  const [words, setWords] = useState("");

  return (
    <SendToCompany className="max-w-form" company={company} words={words}>
      <label className="text-section" htmlFor={id}>
        {t({
          description:
            "Over the field at the end of a company's page, for someone who didn't find what they came for.",
          message: "Looking for something else?",
        })}
      </label>
      <Input
        autoComplete="off"
        id={id}
        maxLength={MAX_ASK_WORDS}
        onChange={(event) => setWords(event.target.value)}
        placeholder={t("What do you want to do?")}
        value={words}
      />
    </SendToCompany>
  );
}
