import { channel } from "node:diagnostics_channel";
import { registerFailureReporter } from "@zoonk/utils/logger";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startSentryLater } from "./start-sentry-later";

const waited = vi.hoisted((): Promise<unknown>[] => []);
const flush = vi.hoisted(() => vi.fn());

vi.mock("@sentry/nextjs", () => ({ flush }));
vi.mock("@vercel/functions", () => ({ waitUntil: (work: Promise<unknown>) => waited.push(work) }));

const ANSWERED = "http.server.response.finish";
const REPORT = { operation: "Saving an answer failed" };

function startWith(report: () => void) {
  const load = vi.fn(async () => {
    await Promise.resolve();
    registerFailureReporter(report);
  });

  startSentryLater(load);
  return load;
}

describe(startSentryLater, () => {
  afterEach(() => {
    globalThis.zoonkFailureReporter = undefined;
    waited.length = 0;
  });

  it("sends a failure from before the first answer, and waits until it left", async () => {
    const sent = vi.fn();
    const load = startWith(sent);

    globalThis.zoonkFailureReporter?.(REPORT);
    globalThis.zoonkFailureReporter?.(REPORT);
    await Promise.all(waited);

    expect(load).toHaveBeenCalledOnce();
    expect(sent.mock.calls).toStrictEqual([[REPORT], [REPORT]]);
    expect(flush).toHaveBeenCalledTimes(2);
  });

  it("loads once, after the first answer that isn't Vercel's health check", () => {
    const load = startWith(vi.fn());

    channel(ANSWERED).publish({ request: { url: "/_vercel/ping" } });

    expect(load).not.toHaveBeenCalled();

    channel(ANSWERED).publish({ request: { url: "/en/c/acme" } });
    channel(ANSWERED).publish({ request: { url: "/en/c/acme" } });

    expect(load).toHaveBeenCalledOnce();
  });
});
