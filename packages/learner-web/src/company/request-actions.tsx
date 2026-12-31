"use client";

import { type BrandRequestView } from "@zoonk/core/brands/problems/brand-request-contract";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { QuietAction } from "@zoonk/ui/components/quiet-action";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";
import { getGoalStartHref } from "../lib/goals/goal-start-hrefs";

/** What to do next: correct it, or go on with whoever can teach it. */
export function RequestActions({
  busy,
  onChange,
  onRetry,
  onStart,
  request,
  zoonkUrl,
}: {
  busy: boolean;
  onChange: () => void;
  onRetry: () => void;
  onStart: () => void;
  request: BrandRequestView;
  zoonkUrl: string;
}) {
  const t = useExtracted();
  const { need, status, words } = request;

  const change = (label: string) => <QuietAction onClick={onChange}>{label}</QuietAction>;

  switch (status) {
    case "beyond":
      return (
        <>
          {change(t("Change it"))}
          <EnterLink
            className="grow lg:grow-0"
            href={`${zoonkUrl}${getGoalStartHref(words || (need ?? ""))}`}
            link={DocumentLink}
            size="lg"
          >
            {t("Learn it on Zoonk")}
          </EnterLink>
        </>
      );
    case "failed":
      return (
        <>
          {change(t("Change it"))}
          <EnterButton busy={busy} className="grow lg:grow-0" onClick={onRetry} size="lg">
            {t("Try again")}
          </EnterButton>
        </>
      );
    case "helps":
      return (
        <>
          {change(
            t({
              description:
                "The button beside “Build my plan”, for a person to correct what we understood of what they want.",
              message: "Fix something",
            }),
          )}
          <EnterButton busy={busy} className="grow lg:grow-0" onClick={onStart} size="lg">
            {t("Build my plan")}
          </EnterButton>
        </>
      );
    case "unsafe":
      return (
        <EnterButton className="grow lg:grow-0" onClick={onChange} size="lg">
          {t("Change it")}
        </EnterButton>
      );
    case "reading":
    case "unclear":
      return null;
    default:
      return status satisfies never;
  }
}
