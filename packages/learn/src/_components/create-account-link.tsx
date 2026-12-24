"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLearnRoutes } from "../learn-context";

export function CreateAccountLink({ href, size = "sm" }: { href?: string; size?: "lg" | "sm" }) {
  const t = useExtracted();
  const routes = useLearnRoutes();

  return (
    <PendingLink
      className={buttonVariants({ size, variant: "outline" })}
      href={href ?? routes.signUp}
      icon={<UserPlusIcon aria-hidden="true" />}
    >
      {t("Create a free account")}
    </PendingLink>
  );
}

/** `SignUpLinks` for a gate inside a page, where neither is the screen's main action. */
export function AccountLinks({ href }: { href?: string }) {
  const t = useExtracted();
  const routes = useLearnRoutes();
  const signUpHref = href ?? routes.signUp;

  return (
    <div className="flex flex-wrap gap-2">
      <CreateAccountLink href={signUpHref} />
      <PendingLink className={buttonVariants({ size: "sm", variant: "ghost" })} href={signUpHref}>
        {t("Log in")}
      </PendingLink>
    </div>
  );
}
