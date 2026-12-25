import { AsyncLocalStorage } from "node:async_hooks";
import { createRequire } from "node:module";
import { afterEach } from "vitest";
import { asAnotherRequest } from "./one-connection-per-transaction";

type Query = (...args: unknown[]) => unknown;
type Pending = { act: () => unknown; matching: RegExp | string };

/** Resolve the very same pg instance that @zoonk/db's client uses. */
const requireDatabaseDependency = createRequire(import.meta.resolve("@zoonk/db"));

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Resolve the installed driver's public Client API without adding a second pg dependency.
const { Client } = requireDatabaseDependency("pg") as { Client: { prototype: { query: Query } } };

const originalQuery = Client.prototype.query;
const acting = new AsyncLocalStorage<boolean>();
const pending: Pending[] = [];

function readText(input: unknown): string | null {
  if (typeof input === "string") {
    return input;
  }

  // A query object of the driver's own, such as a cursor, runs itself.
  return typeof input === "object" &&
    input !== null &&
    "text" in input &&
    typeof input.text === "string" &&
    !("submit" in input)
    ? input.text
    : null;
}

function takePending(input: unknown): Pending | undefined {
  const text = readText(input);

  if (text === null || pending.length === 0 || acting.getStore()) {
    return undefined;
  }

  const index = pending.findIndex(({ matching }) =>
    typeof matching === "string" ? text.includes(matching) : matching.test(text),
  );

  return index === -1 ? undefined : pending.splice(index, 1)[0];
}

Client.prototype.query = function query(this: unknown, ...args: unknown[]) {
  const next = takePending(args[0]);

  if (!next) {
    return Reflect.apply(originalQuery, this, args);
  }

  const acted = acting.run(true, () =>
    asAnotherRequest(async () => {
      await next.act();
    }),
  );

  const send = (): unknown => Reflect.apply(originalQuery, this, args);
  const callback = args.at(-1);

  // pg's pool queries a checked-out client with a callback; direct client queries return a promise.
  if (typeof callback === "function") {
    void acted.then(send, (error: unknown) => {
      Reflect.apply(callback, undefined, [error]);
    });

    return;
  }

  return acted.then(send);
};

afterEach(() => {
  pending.length = 0;
});

/**
 * Runs `act` just before the next statement whose SQL has `matching`, once. When `act` throws, the
 * statement fails with that error, as a request the database drops does. `act` may query, as another
 * request would.
 */
export function beforeNextStatement(matching: RegExp | string, act: () => unknown): void {
  pending.push({ act, matching });
}
