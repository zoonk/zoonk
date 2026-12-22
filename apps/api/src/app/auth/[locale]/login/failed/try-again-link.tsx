"use client";

import { EnterLink } from "@zoonk/ui/components/enter-button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";

export function TryAgainLink({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <EnterLink className="w-full" href={href} link={DocumentLink} size="lg">
      {t("Try again")}
    </EnterLink>
  );
}
