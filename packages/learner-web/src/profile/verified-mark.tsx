import { cn } from "@zoonk/ui/lib/utils";
import { BadgeCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** A company that proved its website and subscribes, or a person who subscribes. */
export function VerifiedMark({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <BadgeCheckIcon
      aria-label={t({
        description:
          "Read by screen readers for the blue check after the name of a company or a person whose page is verified.",
        message: "Verified",
      })}
      className={cn("fill-success stroke-background size-5 shrink-0", className)}
      role="img"
    />
  );
}
