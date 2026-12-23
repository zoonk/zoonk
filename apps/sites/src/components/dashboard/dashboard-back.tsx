"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { BackLink } from "@zoonk/ui/components/page-top";
import { useEscapeClick } from "@zoonk/ui/hooks/use-keyboard";
import { useExtracted } from "next-intl";

export function DashboardBack({ href, label }: { href: string; label: string }) {
  const t = useExtracted();
  const ref = useEscapeClick<HTMLAnchorElement>();

  return (
    <BackLink
      aria-label={t("Back to {page}", { page: label })}
      render={<LearnLink href={href} ref={ref} />}
    >
      {label}
    </BackLink>
  );
}
