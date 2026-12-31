import { BuddyArt } from "@zoonk/learn/buddies/buddy-art";
import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { cn } from "@zoonk/ui/lib/utils";
import { MessageCircleQuestionMarkIcon } from "lucide-react";

const OFFER = { act: "glance" } as const;

const FACE_CLASS = "flex size-[min(1.5rem,36px)] items-center justify-center *:size-full!";

export function AskTutorFace({ identity }: { identity: TutorIdentity }) {
  return (
    <span aria-hidden="true" className={FACE_CLASS}>
      {identity.avatar}
    </span>
  );
}

/**
 * The buddy on a button that opens it: its face alone reads as a picture of somebody, so a question's
 * bubble on the button's corner says what a press does wherever the button has no words. With
 * `offers` the learner looks stuck: the bubble fills and the buddy glances once. The button is its
 * containing block.
 */
export function AskTutorMark({
  identity,
  offers = false,
}: {
  identity: TutorIdentity;
  offers?: boolean;
}) {
  return (
    <>
      {offers && identity.buddy ? (
        <span aria-hidden="true" className={FACE_CLASS}>
          <BuddyArt buddy={identity.buddy} reaction={OFFER} view="face" />
        </span>
      ) : (
        <AskTutorFace identity={identity} />
      )}
      <MessageCircleQuestionMarkIcon
        aria-hidden="true"
        className={cn(
          "absolute -inset-e-2 -top-2 size-5!",
          offers
            ? "fill-selected stroke-selected [&>*:not(:first-child)]:stroke-selected-foreground"
            : "fill-background stroke-muted-foreground lg:hidden",
        )}
        data-offers={offers ? "" : undefined}
        data-slot="question-ask-mark"
      />
    </>
  );
}
