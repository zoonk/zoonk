import { noteNavigationStart, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { describe, expect, it } from "vitest";
import { answerHere, openingAsGuest, openingHere, stayingHere } from "./tap-answer";

const NEVER = new Promise<never>(() => {});

function tab() {
  let here = true;

  return {
    leave: () => {
      here = false;
    },
    stillHere: async () => here,
  };
}

describe(answerHere, () => {
  it("fails a request that never answered while the learner is still there", async () => {
    await expect(answerHere(Promise.reject(new Error("offline")), async () => true)).resolves.toBe(
      "failed",
    );
  });

  it("has nothing to report once the learner left while the request was out, however it ended", async () => {
    const answered = tab();
    const answering = answerHere(Promise.resolve(null), answered.stillHere);
    answered.leave();

    const rejected = tab();
    const rejecting = answerHere(Promise.reject(new Error("502")), rejected.stillHere);
    rejected.leave();

    await expect(answering).resolves.toBe("left");
    await expect(rejecting).resolves.toBe("left");
  });

  it("stops waiting the moment the learner starts a navigation, long before its page shows", async () => {
    const here = stayingHere();
    const waiting = answerHere(NEVER, here);
    noteNavigationStart();

    await expect(here()).resolves.toBe(false);
    await expect(waiting).resolves.toBe("left");
  });

  it("counts a trip away and back before the answer as leaving, though the page is the same", async () => {
    const here = stayingHere();
    noteNavigationStart();
    noteNavigationStart();

    await expect(here()).resolves.toBe(false);
  });

  it("stops waiting the moment the learner leaves while a visitor's guest sign-in is still out", async () => {
    const waiting = answerHere(NEVER, openingAsGuest(NEVER));
    noteNavigationStart();

    await expect(waiting).resolves.toBe("left");
  });

  it("replaces an older open without abandoning an unrelated save on the same page", async () => {
    const request = Promise.withResolvers<boolean>();
    const save = untilNavigation(request.promise);
    const waiting = answerHere(NEVER, openingHere());
    const newest = openingHere();
    request.resolve(false);

    await expect(save).resolves.toBe(false);

    await expect(waiting).resolves.toBe("left");
    await expect(newest()).resolves.toBe(true);
  });
});
