"use client";

import { BackLink } from "@zoonk/ui/components/page-top";
import { useEscapeClick } from "@zoonk/ui/hooks/use-keyboard";
import { useExtracted } from "next-intl";

/** To the question before, which is the page before in the browser's history too. */
export function StepBack() {
  const t = useExtracted();
  const ref = useEscapeClick<HTMLButtonElement>();

  return (
    <BackLink
      aria-label={t("Back to the question before")}
      render={<button onClick={() => globalThis.history.back()} ref={ref} type="button" />}
    >
      {t("New lesson")}
    </BackLink>
  );
}
