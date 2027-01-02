import { type SkillCode } from "@zoonk/core/schools/library/skill-codes";
import { cn } from "@zoonk/ui/lib/utils";
import { ItemCode } from "./item-code";

/** What the official curriculum, or an exam, calls a skill: small, before its name or under it. */
export function SkillCodes({
  className,
  codes,
}: {
  className?: string;
  codes: readonly Pick<SkillCode, "code">[];
}) {
  return (
    codes.length > 0 && (
      <span className={cn("text-muted-foreground inline-flex gap-2 font-normal", className)}>
        {codes.map(({ code }) => (
          <ItemCode key={code}>{code}</ItemCode>
        ))}
      </span>
    )
  );
}
