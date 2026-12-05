import { BuddyArt } from "@zoonk/learn/buddies/buddy-art";
import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";

const OFFER = { act: "glance" } as const;

/**
 * The buddy's face on the button that opens it. With `offers` it has something for this screen: it
 * glances once as the offer arrives (still with reduced motion, where the button's dot says it).
 */
export function AskTutorFace({
  identity,
  offers = false,
}: {
  identity: TutorIdentity;
  offers?: boolean;
}) {
  return (
    <span aria-hidden="true" className="flex size-6 items-center justify-center *:size-6!">
      {offers && identity.buddy ? (
        <BuddyArt buddy={identity.buddy} reaction={OFFER} view="face" />
      ) : (
        identity.avatar
      )}
    </span>
  );
}
