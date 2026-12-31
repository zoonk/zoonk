"use client";

import { AuthBar } from "@/components/auth-bar";
import { EnterLink } from "@zoonk/ui/components/enter-button";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";

export function TryAgainLink({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <AuthBar>
      <EnterLink href={href} link={DocumentLink} size="xl">
        {t("Try again")}
      </EnterLink>
    </AuthBar>
  );
}
