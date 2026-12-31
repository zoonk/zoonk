import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getBrowserApiUrl } from "../browser-api-url";
import {
  hasUntakenAppWrites,
  noteAppWrite,
  noteAppWritesSent,
  noteSettledAppWrite,
  takeSettledAppWrites,
} from "./app-write-ledger";

const PAGE = "https://zoonk.test/en/learn/lesson-1";

function heldWrite() {
  const { promise, reject, resolve } = Promise.withResolvers<null>();
  void noteAppWrite(promise);
  return { fail: () => reject(new Error("The connection dropped")), save: () => resolve(null) };
}

describe("app write ledger", () => {
  beforeEach(async () => {
    vi.stubGlobal("location", new URL(PAGE));
    await takeSettledAppWrites();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("waits for a write still on its way, then takes it once", async () => {
    const write = heldWrite();
    const taken = takeSettledAppWrites();

    write.save();

    await expect(taken).resolves.toBe(true);
    await expect(takeSettledAppWrites()).resolves.toBe(false);
  });

  it("counts a write whose response never arrived, since it may have been saved", async () => {
    const write = heldWrite();
    write.fail();

    await expect(takeSettledAppWrites()).resolves.toBe(true);
  });

  it("leaves a write the next screen sent while the last one's refresh waited, for its own refresh", async () => {
    const left = heldWrite();
    const leftScreenRefresh = takeSettledAppWrites();
    const next = heldWrite();

    left.save();

    await expect(leftScreenRefresh).resolves.toBe(true);

    const nextScreenRefresh = takeSettledAppWrites();
    next.save();

    await expect(nextScreenRefresh).resolves.toBe(true);
  });

  it("leaves another page's write still on its way for that page", async () => {
    vi.stubGlobal("location", new URL("https://zoonk.test/en/learn"));
    const stillSending = heldWrite();
    vi.stubGlobal("location", new URL(PAGE));
    heldWrite().save();

    await expect(takeSettledAppWrites({ from: "/en/learn/lesson-1" })).resolves.toBe(true);

    const learn = takeSettledAppWrites({ from: "/en/learn" });
    stillSending.save();

    await expect(learn).resolves.toBe(true);
  });

  describe("requests the page sends", () => {
    const sendFetch = vi.fn<typeof fetch>();

    beforeEach(() => {
      sendFetch.mockReset().mockImplementation(async () => new Response(null));
      vi.stubGlobal("fetch", sendFetch);

      noteAppWritesSent();
    });

    it("counts a post to the public API, such as a spoken answer, whatever code sends it", async () => {
      const form = new FormData();
      form.set("durationMs", "1200");

      await fetch(`${getBrowserApiUrl()}/v1/steps/step-1/spoken-answers`, {
        body: form,
        method: "POST",
      });

      await expect(takeSettledAppWrites()).resolves.toBe(true);
    });

    it("keeps the pages ready when a lesson only saves its clock as it closes", async () => {
      await fetch("/api/library/lessons/lesson-1/clock", { method: "POST" });

      await expect(takeSettledAppWrites()).resolves.toBe(false);

      await fetch("/api/library/lessons/lesson-1/place", { method: "POST" });

      await expect(takeSettledAppWrites()).resolves.toBe(true);
    });

    it("uses the destination's server read after writes instead of refreshing it again", async () => {
      heldWrite().save();
      await Promise.resolve();
      await fetch("/en/learn?_rsc=next", { headers: { RSC: "1" } });

      await expect(takeSettledAppWrites({ to: "/en/learn" })).resolves.toBe(false);
      await expect(takeSettledAppWrites({ to: "/en/plan" })).resolves.toBe(true);
      await expect(takeSettledAppWrites()).resolves.toBe(false);
    });

    it("refreshes an exam read after hand-in when the workflow saves a grade later", async () => {
      const exam = { to: "/en/exam" };
      await noteAppWrite(Promise.resolve());
      await fetch(exam.to, { headers: { RSC: "1" } });

      await expect(takeSettledAppWrites(exam)).resolves.toBe(false);

      noteSettledAppWrite();

      await expect(takeSettledAppWrites(exam)).resolves.toBe(true);
      await expect(takeSettledAppWrites(exam)).resolves.toBe(false);
    });

    it("refreshes when a destination read started before the last write settled", async () => {
      const write = heldWrite();
      await fetch("/en/learn", { headers: { RSC: "1" } });
      write.save();

      await expect(takeSettledAppWrites({ to: "/en/learn" })).resolves.toBe(true);
    });

    it("tells a page before the take whether its copy predates the writes", async () => {
      expect(hasUntakenAppWrites({ to: "/en/learn" })).toBe(false);

      heldWrite().save();
      await Promise.resolve();
      await fetch("/en/learn", { headers: { RSC: "1" } });

      await vi.waitFor(() => expect(hasUntakenAppWrites({ to: "/en/learn" })).toBe(false));

      expect(hasUntakenAppWrites({ to: "/en/plan" })).toBe(true);

      await expect(takeSettledAppWrites({ to: "/en/plan" })).resolves.toBe(true);
      expect(hasUntakenAppWrites({ to: "/en/plan" })).toBe(false);

      const write = heldWrite();
      await fetch("/en/learn", { headers: { RSC: "1" } });

      expect(hasUntakenAppWrites({ to: "/en/learn" })).toBe(true);

      write.save();
    });

    it("refreshes when a copy loaded ahead of the write is still there to show", async () => {
      await fetch("/en/learn", { headers: { "Next-Router-Prefetch": "2", RSC: "1" } });
      heldWrite().save();
      await Promise.resolve();
      await fetch("/en/learn", { headers: { RSC: "1" } });

      expect(hasUntakenAppWrites({ to: "/en/learn" })).toBe(true);
      await expect(takeSettledAppWrites({ to: "/en/learn" })).resolves.toBe(true);
    });

    it("refreshes again when a read sent before the write lands after its refresh", async () => {
      const answer = Promise.withResolvers<Response>();
      sendFetch.mockReturnValueOnce(answer.promise);

      const read = fetch("/en/learn", { headers: { RSC: "1" } });
      heldWrite().save();

      await expect(takeSettledAppWrites({ to: "/en/learn" })).resolves.toBe(true);
      expect(hasUntakenAppWrites({ to: "/en/learn" })).toBe(false);

      answer.resolve(new Response(null));
      await read;

      await vi.waitFor(() => expect(hasUntakenAppWrites({ to: "/en/learn" })).toBe(true));
      await fetch("/en/learn", { headers: { RSC: "1" } });

      await expect(takeSettledAppWrites({ to: "/en/learn" })).resolves.toBe(true);
    });

    it("does not mistake a prefetch for the navigation's fresh read", async () => {
      heldWrite().save();
      await Promise.resolve();
      await fetch("/en/learn", { headers: { "Next-Router-Prefetch": "1", RSC: "1" } });

      await expect(takeSettledAppWrites({ to: "/en/learn" })).resolves.toBe(true);
    });
  });
});
