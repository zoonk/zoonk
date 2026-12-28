import { cn } from "@zoonk/ui/lib/utils";
import { BadgeCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The page is the company's own: it proved its website and subscribes. */
export function VerifiedMark({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <BadgeCheckIcon
      aria-label={t({
        description:
          "Read by screen readers for the blue check after a company's name: Zoonk checked that the page is the company's own.",
        message: "Verified",
      })}
      className={cn("fill-success stroke-background size-5 shrink-0", className)}
      role="img"
    />
  );
}
