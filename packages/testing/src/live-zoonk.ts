/**
 * No test reaches the live product, whatever address its app was given: Node processes and browsers
 * can't look up its names. A test reads where a link or a redirect leads from the request.
 */
const PRELOAD = `--import=${new URL("refuse-live-zoonk.ts", import.meta.url).href}`;

export function refuseLiveZoonk(environment: NodeJS.ProcessEnv = process.env): {
  NODE_OPTIONS: string;
} {
  const options = environment.NODE_OPTIONS ?? "";
  return { NODE_OPTIONS: options.includes(PRELOAD) ? options : `${options} ${PRELOAD}`.trim() };
}

/** For Chromium's `launchOptions.args`. */
export const REFUSE_LIVE_ZOONK_ARG = `--host-resolver-rules=${["app", "com", "dev"]
  .flatMap((domain) => [`MAP zoonk.${domain} ~NOTFOUND`, `MAP *.zoonk.${domain} ~NOTFOUND`])
  .join(", ")}`;
