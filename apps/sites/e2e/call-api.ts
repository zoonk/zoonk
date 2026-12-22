import { type APIRequestContext } from "@playwright/test";
import { type Ids, type Operation, listAddresses, toBody } from "./operations";

const AT_ONCE = 8;
const SHOWN_LENGTH = 200;

export type Call = { address: string; operation: Operation; status: number; text: string };

export async function callAll({
  headers,
  ids,
  operations: asked,
  origin,
  request,
}: {
  headers: Record<string, string>;
  ids: Ids;
  operations: Operation[];
  origin: string;
  request: APIRequestContext;
}): Promise<Call[]> {
  const calls = asked.flatMap((operation) =>
    listAddresses({ ids, operation }).map((address) => ({ address, operation })),
  );

  const answers: Call[] = [];
  const waiting = calls.values();

  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (const { address, operation } of waiting) {
        const { body, method } = operation;

        // oxlint-disable-next-line eslint/no-await-in-loop -- Each worker takes the next call once its own is answered.
        const response = await request.fetch(`${origin}/v1${address}`, {
          data: body && toBody({ ids, schema: body }),
          headers,
          maxRedirects: 0,
          method: method.toUpperCase(),
        });

        // oxlint-disable-next-line eslint/no-await-in-loop -- As above.
        const text = await response.text();
        answers.push({ address, operation, status: response.status(), text });
      }
    }),
  );

  return answers;
}

export function describeCalls(calls: Call[]) {
  return calls.map(
    ({ address, operation, status, text }) =>
      `${operation.method} ${address} -> ${status} ${text.slice(0, SHOWN_LENGTH)}`,
  );
}
