import dns from "node:dns";
import { syncBuiltinESMExports } from "node:module";

/** Loaded into every Node process a test starts, by `refuseLiveZoonk` in `live-zoonk.ts`. */
const LIVE_ZOONK = /(?:^|\.)zoonk\.(?:app|com|dev)$/iu;

dns.lookup = new Proxy(dns.lookup, {
  apply(lookup, self, args: Parameters<typeof dns.lookup>) {
    const [hostname] = args;

    if (!LIVE_ZOONK.test(hostname)) {
      Reflect.apply(lookup, self, args);
      return;
    }

    const error = new Error(
      `A test asked for ${hostname}, which is the live product. Give the app an address of the test's own (packages/db/src/test-environment.ts), or read the address without opening it.`,
    );

    const answer = args.at(-1);

    if (typeof answer === "function") {
      process.nextTick(answer, error);
    }
  },
});

// `import { lookup } from "node:dns"` reads the replaced one too.
syncBuiltinESMExports();
