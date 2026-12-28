/**
 * No test reaches the live product, whatever address its app was given: this process, and every
 * Node process it starts, can't look up our live names. Each Vitest and Playwright config imports
 * it. JavaScript, since tsx warns on stderr in a process that preloads TypeScript.
 */
import dns from "node:dns";
import { syncBuiltinESMExports } from "node:module";

const LIVE_ZOONK = /(?:^|\.)zoonk\.(?:app|com|dev)$/iu;
const PRELOAD = `--import=${import.meta.url}`;

/** @param {string} hostname */
function refusal(hostname) {
  return LIVE_ZOONK.test(hostname)
    ? new Error(
        `A test asked for ${hostname}, which is the live product. Give the app an address of the test's own (packages/db/src/test-environment.ts), or read the address without opening it.`,
      )
    : null;
}

dns.lookup = new Proxy(dns.lookup, {
  apply(lookup, self, /** @type {[string, ...unknown[]]} */ args) {
    const error = refusal(args[0]);
    const answer = args.at(-1);

    if (error && typeof answer === "function") {
      process.nextTick(answer, error);
    } else {
      Reflect.apply(lookup, self, args);
    }
  },
});

// Playwright's own requests look names up here.
dns.promises.lookup = new Proxy(dns.promises.lookup, {
  /** @returns {unknown} */
  apply(lookup, self, /** @type {[string, ...unknown[]]} */ args) {
    const error = refusal(args[0]);
    return error ? Promise.reject(error) : Reflect.apply(lookup, self, args);
  },
});

// `import { lookup } from "node:dns"` reads the replaced one too.
syncBuiltinESMExports();

if (!process.env.NODE_OPTIONS?.includes(PRELOAD)) {
  process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, PRELOAD].filter(Boolean).join(" ");
}
