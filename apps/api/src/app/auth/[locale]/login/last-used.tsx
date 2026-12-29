import { type LoginMethod } from "@zoonk/auth/last-login";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const SHOWN: Record<LoginMethod, string> = {
  apple: "in-data-[last-login=apple]:block",
  "email-otp": "in-data-[last-login=email-otp]:block",
  google: "in-data-[last-login=google]:block",
  microsoft: "in-data-[last-login=microsoft]:block",
  passkey: "in-data-[last-login=passkey]:block",
};

/** Sits on the outline of the way in this browser used last, so it never meets a long label. */
export function LastUsed({ children, method }: { children: React.ReactNode; method: LoginMethod }) {
  const t = useExtracted();

  return (
    <div className="relative">
      {children}
      <span
        className={cn(
          "bg-background text-muted-foreground pointer-events-none absolute inset-e-3 top-0 hidden -translate-y-1/2 px-1.5 text-xs leading-4",
          SHOWN[method],
        )}
      >
        {t({
          description:
            "A small mark on one of the login buttons: the one this person logged in with last time.",
          message: "Last used",
        })}
      </span>
    </div>
  );
}
