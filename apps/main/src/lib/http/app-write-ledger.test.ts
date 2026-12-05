import { getBrowserApiUrl } from "@/lib/browser-api-url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  hasUntakenAppWrites,
  noteAppWrite,
  noteAppWritesSent,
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

  it("takes the writes sent from the page the learner leaves, and others saved by then", async () => {
    vi.stubGlobal("location", new URL("https://zoonk.test/en/today"));
    heldWrite().save();
    vi.stubGlobal("location", new URL(PAGE));
    heldWrite().save();

    await expect(takeSettledAppWrites({ from: "/en/learn/lesson-1" })).resolves.toBe(true);
    await expect(takeSettledAppWrites()).resolves.toBe(false);
  });

  it("leaves another page's write still on its way for that page", async () => {
    vi.stubGlobal("location", new URL("https://zoonk.test/en/today"));
    const stillSending = heldWrite();
    vi.stubGlobal("location", new URL(PAGE));
    heldWrite().save();

    await expect(takeSettledAppWrites({ from: "/en/learn/lesson-1" })).resolves.toBe(true);

    const today = takeSettledAppWrites({ from: "/en/today" });
    stillSending.save();

    await expect(today).resolves.toBe(true);
  });

  describe("requests the page sends", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "fetch",
        vi.fn(() => Promise.resolve(new Response(null))),
      );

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

    it("counts a post to the app's own routes, such as a lesson's start", async () => {
      await fetch(
        new Request(new URL("/api/library/lessons/lesson-1/starts", PAGE), { method: "POST" }),
      );

      await expect(takeSettledAppWrites()).resolves.toBe(true);
    });

    it("uses the destination's server read after writes instead of refreshing it again", async () => {
      heldWrite().save();
      await Promise.resolve();
      await fetch("/en/today?_rsc=next", { headers: { RSC: "1" } });

      await expect(takeSettledAppWrites({ to: "/en/today" })).resolves.toBe(false);
      await expect(takeSettledAppWrites({ to: "/en/plan" })).resolves.toBe(true);
      await expect(takeSettledAppWrites()).resolves.toBe(false);
    });

    it("waits for the navigation's existing read when its shell commits before the response", async () => {
      const response = Promise.withResolvers<Response>();

      vi.stubGlobal(
        "fetch",
        vi.fn(() => response.promise),
      );

      noteAppWritesSent();
      heldWrite().save();
      await Promise.resolve();
      void fetch("/en/today", { headers: { RSC: "1" } });
      const refresh = takeSettledAppWrites({ to: "/en/today" });
      await Promise.resolve();
      response.resolve(new Response(null));

      await expect(refresh).resolves.toBe(false);
    });

    it("refreshes when a destination read started before the last write settled", async () => {
      const write = heldWrite();
      await fetch("/en/today", { headers: { RSC: "1" } });
      write.save();

      await expect(takeSettledAppWrites({ to: "/en/today" })).resolves.toBe(true);
    });

    it("tells a page before the take whether its copy predates the writes", async () => {
      expect(hasUntakenAppWrites({ to: "/en/today" })).toBe(false);

      const write = heldWrite();
      await fetch("/en/today", { headers: { RSC: "1" } });

      expect(hasUntakenAppWrites({ to: "/en/today" })).toBe(true);

      write.save();
      await Promise.resolve();
      await fetch("/en/today", { headers: { RSC: "1" } });

      await vi.waitFor(() => expect(hasUntakenAppWrites({ to: "/en/today" })).toBe(false));

      expect(hasUntakenAppWrites({ to: "/en/plan" })).toBe(true);

      await expect(takeSettledAppWrites({ to: "/en/plan" })).resolves.toBe(true);
      expect(hasUntakenAppWrites({ to: "/en/plan" })).toBe(false);
    });

    it("tells a page its copy predates the writes until the navigation's read has all arrived", async () => {
      const response = Promise.withResolvers<Response>();

      vi.stubGlobal(
        "fetch",
        vi.fn(() => response.promise),
      );

      noteAppWritesSent();
      heldWrite().save();
      await Promise.resolve();
      const read = fetch("/en/mock/block-1", { headers: { RSC: "1" } });

      expect(hasUntakenAppWrites({ to: "/en/mock/block-1" })).toBe(true);

      const body = Promise.withResolvers<null>();

      const stream = new ReadableStream({
        start: async (controller) => {
          await body.promise;
          controller.close();
        },
      });

      response.resolve(new Response(stream));
      await read;

      expect(hasUntakenAppWrites({ to: "/en/mock/block-1" })).toBe(true);

      body.resolve(null);
      await vi.waitFor(() => expect(hasUntakenAppWrites({ to: "/en/mock/block-1" })).toBe(false));
    });

    it("does not count Next's metadata-only request as reading the page's data", async () => {
      heldWrite().save();
      await Promise.resolve();

      await fetch("/en/today", {
        headers: {
          "Next-Router-State-Tree": encodeURIComponent(
            JSON.stringify(["", {}, null, "metadata-only"]),
          ),
          RSC: "1",
        },
      });

      await expect(takeSettledAppWrites({ to: "/en/today" })).resolves.toBe(true);
    });

    it("does not mistake a prefetch for the navigation's fresh read", async () => {
      heldWrite().save();
      await Promise.resolve();
      await fetch("/en/today", { headers: { "Next-Router-Prefetch": "1", RSC: "1" } });

      await expect(takeSettledAppWrites({ to: "/en/today" })).resolves.toBe(true);
    });

    it("leaves reads, Server Actions and other sites' requests alone", async () => {
      await Promise.all([
        fetch("/api/learner/summary"),
        fetch(`${getBrowserApiUrl()}/v1/generations/run-1`),
        fetch(PAGE, { headers: { "next-action": "abc" }, method: "POST" }),
        fetch("/_vercel/insights/view", { method: "POST" }),
        fetch("https://us.i.posthog.com/e/", { method: "POST" }),
      ]);

      await expect(takeSettledAppWrites()).resolves.toBe(false);
    });
  });
});
