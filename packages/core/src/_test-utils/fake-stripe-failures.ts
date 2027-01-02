type Row = Record<string, unknown> & { id: string };

type Rows = { checkouts: readonly Row[]; invoices: readonly Row[]; subscriptions: readonly Row[] };

type Call = (first: never, ...others: never[]) => unknown;

/** Which customer a call is about: it says so, or names something of theirs. */
function findCustomer(rows: Rows, asked: unknown): string | null {
  const customer = typeof asked === "object" && asked !== null ? asked : {};

  if ("customer" in customer && typeof customer.customer === "string") {
    return customer.customer;
  }

  const own = [...rows.subscriptions, ...rows.invoices, ...rows.checkouts].find(
    ({ id }) => id === asked,
  );

  return typeof own?.customer === "string" ? own.customer : null;
}

export const STRIPE_DOWN = "Stripe is down";

/** A list is read page by page, so what's refused is asked for its pages too. */
function refuse() {
  const refused = Promise.reject(new Error(STRIPE_DOWN));
  // Whoever asks for the pages waits for those alone.
  refused.catch(() => null);
  return Object.assign(refused, { autoPagingToArray: () => refused });
}

/** Calls that go unanswered, by whose they are. */
export function makeFailures(rows: Rows) {
  /** How many more calls about a customer nobody answers. */
  const failures = new Map<string, number>();

  function failing<Calls extends Record<string, Call>>(calls: Calls): Calls {
    return new Proxy(calls, {
      get: (target, name: string) => {
        const call = target[name];

        return (first: never, ...others: never[]) => {
          const customer = findCustomer(rows, first) ?? "";
          const left = failures.get(customer) ?? 0;

          if (left > 0) {
            failures.set(customer, left - 1);
            return refuse();
          }

          return call?.(first, ...others);
        };
      },
    });
  }

  const fail = (customer: string, times: number) => failures.set(customer, times);
  return { fail, failing };
}
