import { reportRequestError } from "@zoonk/utils/sentry";

const mark = (what: string) => {
  const { system, user } = process.cpuUsage();
  ((globalThis as any).probe ??= []).push([what, Math.round(performance.now()), Math.round((system + user) / 1000)]);
};

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    mark("register");
    (globalThis as any).probeMark = mark;
    const { subscribe } = await import("node:diagnostics_channel");
    subscribe("http.server.request.start", (message: any) => mark(`request ${String(message.request?.method)} ${String(message.request?.url).split("?")[0].split("/").length}`));
    subscribe("http.server.response.finish", () => {
      mark("answered");
      setTimeout(() => { if ((globalThis as any).probe.length > 0) { console.log(`PROBE ${JSON.stringify((globalThis as any).probe)}`); (globalThis as any).probe = []; } }, 700);
    });
    (globalThis as any).zoonkQueryTimer = () => { mark("query"); return () => mark("query done"); };
    const [{ startSentryLater }, { registerServerSinks }] = await Promise.all([
      import("@zoonk/core/analytics/start-sentry-later"),
      import("@zoonk/core/server-sinks"),
    ]);

    startSentryLater(async () => { mark("sentry starts"); await import("../sentry.server.config"); mark("sentry loaded"); });
    mark("registered");

    // Better Auth serves this app's sign-ins and sign-outs here.
    registerServerSinks();
  }
}

export const onRequestError = reportRequestError;
