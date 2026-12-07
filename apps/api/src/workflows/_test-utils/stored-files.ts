import { vi } from "vitest";

export const STORED = "https://blob.test/";

/**
 * Serves every file the test stored, as its own URL's bytes, so a check can read a clip back and a
 * test can tell which clip it heard. Other requests go out as they would.
 */
export function serveStoredFiles(): void {
  const fetchOther = globalThis.fetch;

  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : input.toString();

    return url.startsWith(STORED)
      ? Promise.resolve(
          new Response(new TextEncoder().encode(url), {
            headers: { "content-type": "audio/mpeg" },
          }),
        )
      : fetchOther(input, init);
  });
}
