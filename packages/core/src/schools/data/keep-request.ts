import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Rows read while a file is already on its way, each still as part of the request that asked for it. What's read then
 * runs outside of it, where a cached read such as a skill's name fails and cuts the file short.
 */
export function keepRequest<Row>(rows: AsyncGenerator<Row>): AsyncGenerator<Row> {
  const inRequest = AsyncLocalStorage.snapshot();

  async function* readInRequest(): AsyncGenerator<Row> {
    try {
      let step = await inRequest(() => rows.next());

      while (!step.done) {
        yield step.value;
        // oxlint-disable-next-line no-await-in-loop -- Each follows the one before.
        step = await inRequest(() => rows.next());
      }
    } finally {
      // Whoever stopped the download stops the reading too.
      await inRequest(() => rows.return(null));
    }
  }

  return readInRequest();
}
