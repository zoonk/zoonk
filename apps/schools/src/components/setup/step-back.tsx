"use client";

import { BackLink } from "@zoonk/ui/components/page-top";
import { useExtracted } from "next-intl";

/** Back to the question before, which is on this same page. */
export function StepBack({ onBack }: { onBack: () => void }) {
  const t = useExtracted();

  return (
    <BackLink aria-label={t("Back")} render={<button onClick={onBack} type="button" />}>
      {t("Back")}
    </BackLink>
  );
}
