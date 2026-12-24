import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

/** A file for whoever asked, written as each part is read, so years of it never sit whole in memory. */
export function fileResponse(
  parts: AsyncGenerator<string, void>,
  { name, type }: { name: string; type: "text/csv" | "text/plain" },
): Response {
  const encoder = new TextEncoder();
  // The rest is read after the route answered, and each part asks again who this is.
  const inRequest = AsyncLocalStorage.snapshot();

  const file = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const part = await inRequest(() => parts.next());

      if (part.done) {
        controller.close();
      } else {
        controller.enqueue(encoder.encode(part.value));
      }
    },
    start(controller) {
      // Without it, Excel reads an accent as two letters.
      controller.enqueue(encoder.encode("\uFEFF"));
    },
  });

  return new Response(file, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Content-Type": `${type}; charset=utf-8`,
    },
  });
}
