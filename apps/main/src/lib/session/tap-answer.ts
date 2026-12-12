import { type GuestSession } from "@/lib/guest/ensure-guest-session";
import { learnerStaying } from "@/lib/learner/learner-store";
import { LEFT, currentVisit, untilNavigation } from "@zoonk/ui/lib/page-visit";

let nextOpen = Promise.withResolvers<"left">();

/** A new destination can replace another tap even if it never leaves this page. */
function supersedeOpen() {
  nextOpen.resolve("left");
  nextOpen = Promise.withResolvers();
}

function currentTap() {
  const here = currentVisit();
  const open = nextOpen;
  return () => here() && open === nextOpen;
}

function staysSince(here: () => boolean, learner?: string): () => Promise<boolean> {
  const learnerHere = learnerStaying(learner);
  return async () => (await learnerHere()) && here();
}

/**
 * The learner stays while the one the tap was made for (`learner`, the one its page was drawn for,
 * when known) still holds the session and starts no navigation, even one still loading.
 */
export function stayingHere(learner?: string): () => Promise<boolean> {
  return staysSince(currentTap(), learner);
}

/** A tap that opens something is the learner's newest intent: an open tapped before it gives way. */
export function openingHere(learner?: string): () => Promise<boolean> {
  supersedeOpen();
  return stayingHere(learner);
}

/**
 * An open that signs a visitor in as a guest first: it holds to the learner that sign-in gives, not
 * the visitor who tapped, and counts navigations from the tap, so leaving during the sign-in counts.
 */
export function openingAsGuest(signIn: Promise<GuestSession>): () => Promise<boolean> {
  supersedeOpen();
  const here = currentTap();

  return async () => {
    const guest = await signIn;
    return staysSince(here, guest.status === "ready" ? guest.learnerId : undefined)();
  };
}

/**
 * The answer to a request a tap sent, "failed" when the request failed while the learner is still
 * there, or "left" once they left: the screen they left has nothing to report even when they come
 * back, and the request itself still completes. It stops waiting as a navigation starts, even while
 * it still checks who holds the session: React holds every navigation until a pending async
 * transition ends, so a tap waiting inside one would hold the learner's tab press until it was done.
 */
export async function answerHere<T>(
  request: Promise<T>,
  stillHere: () => Promise<boolean>,
): Promise<{ answer: T } | "failed" | "left"> {
  const answered = request.then(
    (answer) => ({ answer }),
    () => "failed" as const,
  );

  const result = await untilNavigation(
    Promise.race([
      nextOpen.promise,
      answered.then(async (answer) => ((await stillHere()) ? answer : ("left" as const))),
    ]),
  );

  return result === LEFT ? "left" : result;
}
