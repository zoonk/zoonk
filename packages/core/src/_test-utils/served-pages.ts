import { type BodyInit, Response as PageResponse, fetch } from "undici";
import { vi } from "vitest";

/** Answers every download with one page. The test mocks `undici`. */
export function servePage(body: BodyInit, contentType = "text/plain") {
  vi.mocked(fetch).mockImplementation(
    async () => new PageResponse(body, { headers: { "content-type": contentType } }),
  );
}

export function requestedUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === "string") {
    return input;
  }

  return "href" in input ? input.href : input.url;
}
