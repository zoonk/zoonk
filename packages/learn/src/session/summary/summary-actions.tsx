"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { LearnLink } from "../../learn-link";

export function SeeMistakesLink({ className, href }: { className?: string; href: string }) {
  const t = useExtracted();

  return (
    <LearnLink
      className={buttonVariants({
        className: cn("max-w-full shrink-0 max-lg:px-4", className),
        size: "xl",
        variant: "outline",
      })}
      data-slot="question-second-action"
      href={href}
    >
      {t("See mistakes")}
    </LearnLink>
  );
}
