import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { LogInIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { CurrentPageLoginLink } from "./current-page-login-link";

export async function LoginBarLink({ className, edge }: { className?: string; edge?: "end" }) {
  const t = await getExtracted();

  return (
    <CurrentPageLoginLink
      className={cn(
        buttonVariants({ edge, size: "bar", variant: "ghost" }),
        "max-w-none",
        className,
      )}
      icon={<LogInIcon aria-hidden="true" />}
    >
      {t("Log in")}
    </CurrentPageLoginLink>
  );
}
