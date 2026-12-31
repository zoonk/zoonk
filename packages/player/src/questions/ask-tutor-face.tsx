import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { cn } from "@zoonk/ui/lib/utils";
import { MessageCircleQuestionMarkIcon } from "lucide-react";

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

/**
 * The icon of a button that opens the buddy, wherever the button doesn't show its name: the buddy's
 * face there reads as a picture of somebody, not as a way to ask. It's quiet until `offers`, when the
 * learner looks stuck and the bubble fills in amber, a suggestion's color.
 */
export function AskTutorIcon({
  className,
  offers = false,
}: {
  className?: string;
  offers?: boolean;
}) {
  return (
    <MessageCircleQuestionMarkIcon
      aria-hidden="true"
      className={cn(
        "size-6!",
        offers
          ? "text-warning [&>path:not(:first-child)]:stroke-warning-foreground fill-current"
          : "text-muted-foreground",
        className,
      )}
    />
  );
}
