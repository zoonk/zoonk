import "./refuse-live-zoonk.mjs";

/** For Chromium's `launchOptions.args`: a browser under test can't look up our live names either. */
export const REFUSE_LIVE_ZOONK_ARG = `--host-resolver-rules=${["app", "com", "dev"]
  .flatMap((domain) => [`MAP zoonk.${domain} ~NOTFOUND`, `MAP *.zoonk.${domain} ~NOTFOUND`])
  .join(", ")}`;
