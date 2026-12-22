import { CurrentPageLoginLink } from "@/components/current-page-login-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { LogInIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

export async function LoginBarLink({
  className,
  edge,
  variant = "ghost",
}: {
  className?: string;
  edge?: "end";
  variant?: "ghost" | "outline";
}) {
  const t = await getExtracted();

  return (
    <CurrentPageLoginLink
      className={cn(buttonVariants({ edge, size: "bar", variant }), "max-w-none", className)}
      icon={<LogInIcon aria-hidden="true" />}
    >
      {t("Log in")}
    </CurrentPageLoginLink>
  );
}
