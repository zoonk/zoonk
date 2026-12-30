"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useCopy } from "@zoonk/learn/_utils/use-copy";
import { useExtracted } from "next-intl";

export function CopyLink({ url }: { url: string }) {
  const t = useExtracted();
  const { copy, isCopied } = useCopy();

  return (
    <EnterButton onClick={() => void copy(url)} size="lg">
      {isCopied ? t("Copied") : t("Copy link")}
    </EnterButton>
  );
}
