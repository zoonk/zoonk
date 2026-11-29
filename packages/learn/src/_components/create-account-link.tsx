"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLearnRoutes } from "../learn-context";

export function CreateAccountLink({ href }: { href?: string }) {
  const t = useExtracted();
  const routes = useLearnRoutes();

  return (
    <PendingLink
      className={buttonVariants({ size: "sm", variant: "outline" })}
      href={href ?? routes.signUp}
      icon={<UserPlusIcon aria-hidden="true" />}
    >
      {t("Create a free account")}
    </PendingLink>
  );
}
