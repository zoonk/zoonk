import { AsyncLocalStorage } from "node:async_hooks";
import { describe, expect, it } from "vitest";
import { keepRequest } from "./keep-request";

describe(keepRequest, () => {
  it("reads every row as part of the request that asked, whoever takes them later", async () => {
    const request = new AsyncLocalStorage<string>();

    async function* readRows() {
      for (const row of [1, 2, 3]) {
        // oxlint-disable-next-line no-await-in-loop -- One after another, as a file is written.
        await Promise.resolve();
        yield `${row} ${request.getStore()}`;
      }
    }

    const rows = request.run("theirs", () => keepRequest(readRows()));

    await expect(Array.fromAsync(rows)).resolves.toStrictEqual([
      "1 theirs",
      "2 theirs",
      "3 theirs",
    ]);
  });
});
