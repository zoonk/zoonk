import { setImmediate } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  guest: vi.fn(async () => ({ learnerId: "learner", status: "ready" })),
  here: true,
  send: vi.fn<typeof fetch>(),
}));

vi.mock("@/lib/guest/ensure-guest-session", () => ({ ensureGuestSession: mocks.guest }));
vi.mock("@/lib/session/tap-answer", () => ({ stayingHere: () => async () => mocks.here }));

const LESSON = "766616a9-d57d-40b3-891f-067742f5837e";

const OPENING = {
  goalId: "289775ed-1f10-4589-9c4d-e429b219deaa",
  setId: "c2f261a8-b154-47f5-ac96-a832828857c7",
  stopKey: `lesson:${LESSON}`,
};

async function startModule() {
  return import("@/app/[lang]/(instant)/learn/[lessonId]/start-library-lesson");
}

describe("the lesson adapter's study-start policy", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.here = true;
    vi.stubGlobal("navigator", { onLine: true, userActivation: { hasBeenActive: true } });
    vi.stubGlobal("fetch", mocks.send);

    mocks.send.mockImplementation(async () =>
      Response.json({ opening: { kind: "today" }, status: "opened" }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([true, false])(
    "holds the whole request until activation (UserActivation supported: %s)",
    async (supported) => {
      const activation = { hasBeenActive: false };

      vi.stubGlobal("navigator", {
        onLine: true,
        userActivation: supported ? activation : undefined,
      });

      const events = new EventTarget();
      vi.stubGlobal("addEventListener", events.addEventListener.bind(events));
      vi.stubGlobal("removeEventListener", events.removeEventListener.bind(events));
      const { startLibraryLesson } = await startModule();
      const onOpened = vi.fn();

      const pending = startLibraryLesson({
        lessonId: LESSON,
        onOpened,
        opening: OPENING,
        studySessionId: null,
      });

      await Promise.resolve();

      expect(mocks.guest).not.toHaveBeenCalled();
      expect(mocks.send).not.toHaveBeenCalled();

      events.dispatchEvent(new Event("pointerdown"));
      await Promise.resolve();

      expect(mocks.send).not.toHaveBeenCalled();

      if (supported) {
        for (const event of ["click", "keydown", "pointerup", "touchend"]) {
          events.dispatchEvent(new Event(event));
        }
      }

      await Promise.resolve();

      expect(mocks.send).not.toHaveBeenCalled();

      activation.hasBeenActive = true;
      events.dispatchEvent(new Event("pointerup"));

      await expect(pending).resolves.toStrictEqual({ reason: "opened" });
      expect(mocks.send).toHaveBeenCalledOnce();

      const sentBody = mocks.send.mock.calls[0]?.[1]?.body;

      if (typeof sentBody !== "string") {
        throw new TypeError("Expected the JSON start body");
      }

      const body: unknown = JSON.parse(sentBody);

      expect(body).toMatchObject({ stop: OPENING });
      expect(onOpened).toHaveBeenCalledOnce();
    },
  );

  it.each([true, false])(
    "waits to open a prefetched lesson offline and checks the visit on reconnect (still here: %s)",
    async (stillHere) => {
      const events = new EventTarget();
      const browser = { onLine: false, userActivation: { hasBeenActive: true } };
      vi.stubGlobal("navigator", browser);
      vi.stubGlobal("addEventListener", events.addEventListener.bind(events));
      const { startLibraryLesson } = await startModule();

      const pending = startLibraryLesson({
        lessonId: LESSON,
        opening: OPENING,
        studySessionId: null,
      });

      await setImmediate();

      expect(mocks.guest).not.toHaveBeenCalled();
      expect(mocks.send).not.toHaveBeenCalled();

      mocks.here = stillHere;
      browser.onLine = true;
      events.dispatchEvent(new Event("online"));

      await expect(pending).resolves.toStrictEqual({ reason: stillHere ? "opened" : "failed" });
      expect(mocks.send).toHaveBeenCalledTimes(stillHere ? 1 : 0);
    },
  );

  it("does not apply an alternative opening after the originating navigation ends", async () => {
    const { startLibraryLesson } = await startModule();
    const onOpened = vi.fn();

    mocks.send.mockImplementation(async () => {
      mocks.here = false;
      return Response.json({ opening: { kind: "today" }, status: "opened" });
    });

    await expect(
      startLibraryLesson({ lessonId: LESSON, onOpened, opening: OPENING, studySessionId: null }),
    ).resolves.toStrictEqual({ reason: "failed" });

    expect(onOpened).not.toHaveBeenCalled();
  });

  it("never falls back to a standalone request for malformed URL intent", async () => {
    const { startLibraryLesson } = await startModule();

    await expect(
      startLibraryLesson({ lessonId: LESSON, opening: "invalid", studySessionId: null }),
    ).resolves.toStrictEqual({ reason: "notFound" });

    expect(mocks.guest).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
