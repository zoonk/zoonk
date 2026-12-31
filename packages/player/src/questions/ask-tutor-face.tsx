import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { cn } from "@zoonk/ui/lib/utils";
import { MessageCircleIcon, MessageCircleQuestionMarkIcon } from "lucide-react";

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
      className={cn("flex size-6 items-center justify-center *:size-full!", className)}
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
  if (offers) {
    return (
      <MessageCircleIcon
        aria-hidden="true"
        className={cn("text-warning size-6 fill-current", className)}
      >
        <path
          className="stroke-warning-foreground"
          d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5M12 17h.01"
        />
      </MessageCircleIcon>
    );
  }

  return (
    <MessageCircleQuestionMarkIcon
      aria-hidden="true"
      className={cn("text-muted-foreground size-6", className)}
    />
  );
}
