import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { cn } from "@zoonk/ui/lib/utils";

export function AskTutorFace({
  className,
  identity,
}: {
  className?: string;
  identity: TutorIdentity;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-[min(1.5rem,36px)] items-center justify-center *:size-full!",
        className,
      )}
    >
      {identity.avatar}
    </span>
  );
}
